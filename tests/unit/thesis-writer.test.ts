// Redactor de tesis (TesisLab Pro integrado): formato de citas, marcas del
// editor, creación desde una evaluación, guardado con versión, borradores con
// IA en segundo plano, permisos y exportación a Word.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/server/ai/types";
import { createMemoryRateLimiter } from "@/server/auth/rate-limit";
import { getEnv } from "@/server/config/env";
import { registerHandler } from "@/server/handlers/auth";
import type { AppDeps } from "@/server/handlers/deps";
import { createDraftHandler, createProjectHandler, deleteProjectHandler, exportProjectHandler, getDraftHandler, getProjectHandler, refFromCitation, saveProjectHandler } from "@/server/handlers/thesis-writer";
import { inspectPdf } from "@/server/pdf/inspect";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { renderThesisDocx } from "@/server/thesis/docx";
import { DRAFT_JOB_PREFIX, draftPrompt, runDraft } from "@/server/thesis/draft";
import { emptyProject, formatRef, parseInline, progress, sectionsFromTemplate, TEMPLATES, type ThesisRef } from "@/lib/thesis-writer";

const APP = "https://scivalid.example.org";
const REF: ThesisRef = { id: "r1", tipo: "articulo", anio: "2021", autores: "Pérez A; López B", titulo: "PD-L1 en cáncer gástrico.", fuente: "Rev Med Mex", vols: "15(2):45-68", doi: "10.1000/xyz", pmid: "123" };

describe("plantillas, citas y marcas del editor", () => {
  it("conserva las 6 plantillas de TesisLab y añade las médicas", () => {
    expect(Object.keys(TEMPLATES)).toEqual(["medica", "patologia", "imryd", "servqual", "cualitativa", "educacion", "caso", "blank"]);
    expect(TEMPLATES.imryd!.secs).toHaveLength(16);
    expect(TEMPLATES.patologia!.secs.some((s) => /STARD/.test(s.instr))).toBe(true);
    const secs = sectionsFromTemplate("medica");
    expect(new Set(secs.map((s) => s.id)).size).toBe(secs.length);
  });

  it("formatea Vancouver, APA 7 e IEEE", () => {
    expect(formatRef(REF, "Vancouver")).toBe("Pérez A, López B. PD-L1 en cáncer gástrico. Rev Med Mex. 2021;15(2):45-68. https://doi.org/10.1000/xyz PMID: 123.");
    expect(formatRef(REF, "APA 7")).toBe("Pérez A, López B (2021). PD-L1 en cáncer gástrico. Rev Med Mex, 15(2):45-68. https://doi.org/10.1000/xyz");
    expect(formatRef(REF, "IEEE").startsWith('Pérez A, López B, "PD-L1 en cáncer gástrico," Rev Med Mex')).toBe(true);
    const many = { ...REF, autores: "A A; B B; C C; D D; E E; F F; G G" };
    expect(formatRef(many, "Vancouver").startsWith("A A, B B, C C, D D, E E, F F, et al.")).toBe(true);
  });

  it("negritas y cursivas con las marcas de TesisLab (**…** y _…_)", () => {
    expect(parseInline("Texto **clave** y _cursiva_.")).toEqual([{ text: "Texto " }, { text: "clave", bold: true }, { text: " y " }, { text: "cursiva", italic: true }, { text: "." }]);
  });

  it("extrae campos de una cita de PubMed", () => {
    const r = refFromCitation({ citation: "Pérez A, López B, et al. Título del estudio. J Pathol. 2022.", year: 2022, pmid: "99" });
    expect([r.autores, r.titulo, r.fuente, r.anio, r.pmid]).toEqual(["Pérez A; López B", "Título del estudio", "J Pathol", "2022", "99"]);
  });
});

function fakeLLM(): LLMProvider & { calls: LLMRequest[] } {
  const calls: LLMRequest[] = [];
  return { id: "anthropic", model: "claude-sonnet-5-5", calls, async complete(req) { calls.push(req); return { output: { text: "Primer párrafo [1].\n\nSegundo párrafo [CITAR: prevalencia].", notes: ["Añade datos locales."] }, model: "m" }; } };
}

function makeDeps(llmConnected = true) {
  const queued: string[] = [];
  const d: AppDeps = {
    repos: createMemoryRepositories(),
    env: getEnv({ NODE_ENV: "test", APP_URL: APP }),
    storage: createLocalStorage(mkdtempSync(path.join(tmpdir(), "tw-"))),
    inspectPdf, llmConnected, llmInfo: { provider: "anthropic", model: "claude-sonnet-5-5" },
    jobs: { enqueue: (id) => void queued.push(id) },
    limiters: { login: createMemoryRateLimiter(5, 1e5), register: createMemoryRateLimiter(9, 1e5), upload: createMemoryRateLimiter(9, 1e5), lookup: createMemoryRateLimiter(5, 1e5) },
  };
  return { d, queued };
}
async function signUp(d: AppDeps, email: string) {
  const res = await registerHandler(d)(new Request(APP + "/api/register", { method: "POST", headers: { "content-type": "application/json", origin: APP }, body: JSON.stringify({ name: "Residente", email, password: "residencia2026" }) }));
  return res.headers.get("set-cookie")!.split(";")[0]!;
}
const call = (method: string, url: string, cookie: string, body?: unknown) =>
  new Request(APP + url, { method, headers: { cookie, origin: APP, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

describe("API del redactor", () => {
  it("crea desde una evaluación con PICO, objetivos, metodología y referencias reales", async () => {
    const { d } = makeDeps();
    const c = await signUp(d, "ana@x.org");
    const user = (await d.repos.users.findByEmail("ana@x.org"))!;
    const { id: evId } = await d.repos.theses.create(user.id, { title: "PD-L1 en carcinoma gástrico", question: "¿Se asocia?", objective: "Determinar la asociación.", population: null, design: null, setting: null, expectedSample: null, timeframe: null, specialty: "Anatomía Patológica", protocolText: null, protocolFileName: null }, { modelProvider: null, modelName: null });
    await d.repos.theses.systemSaveResult(evId, {
      overallScore: 70, verdict: "RECOMENDADO_CON_AJUSTES",
      result: {
        summary: "s", pico: { population: "P", intervention: "I", comparison: "C", outcome: "O", reformulatedQuestion: "¿PD-L1 se asocia con el estadio?" },
        finer: [], novelty: { statement: "", relatedRefs: [] }, feasibility: [],
        methodology: { recommendedDesign: "Transversal analítico", justification: "j", variables: ["PD-L1"], biases: [], analysis: "Chi cuadrada", sampleSizeNote: "n" },
        pros: [], cons: [], redFlags: [], suggestions: [], alternativeQuestions: [],
        literature: { query: "q", total: 1, lastFiveYears: 1, systematicReviews: 0, errors: [], references: [{ ref: "R1", citation: "Kim J, Lee S. PD-L1 in gastric cancer. Gastric Cancer. 2020.", source: "PUBMED", pmid: "111", url: "u", year: 2020, isReview: false }] },
        scoring: { overall: 70, verdict: "RECOMENDADO_CON_AJUSTES", verdictReason: "" }, generatedAt: new Date().toISOString(),
      },
    });
    const res = await createProjectHandler(d)(call("POST", "/api/thesis-projects", c, { evaluationId: evId }));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const p = (await d.repos.thesisProjects.findForUser(id, user.id))!;
    expect(p.data.template).toBe("patologia");
    expect(p.title).toBe("PD-L1 en carcinoma gástrico");
    expect(p.data.config.disenio).toBe("Transversal analítico");
    const problem = p.data.secs.find((s) => /Planteamiento/.test(s.label))!;
    expect(p.data.text[problem.id]).toContain("¿PD-L1 se asocia con el estadio?");
    expect(p.data.refs[0]).toMatchObject({ autores: "Kim J; Lee S", titulo: "PD-L1 in gastric cancer", pmid: "111", anio: "2020" });
    // Otra persona no puede usar esa evaluación.
    const bob = await signUp(d, "bob@x.org");
    expect((await createProjectHandler(d)(call("POST", "/api/thesis-projects", bob, { evaluationId: evId }))).status).toBe(404);
  });

  it("guarda con versión (409 si otra pestaña guardó antes), valida y respeta la propiedad", async () => {
    const { d } = makeDeps();
    const c = await signUp(d, "c@x.org");
    const { id } = (await (await createProjectHandler(d)(call("POST", "/api/thesis-projects", c, {}))).json()) as { id: string };
    const data = emptyProject();
    data.config.titulo = "Mi tesis";
    data.secs = sectionsFromTemplate("imryd");
    data.text[data.secs[1]!.id] = "Hola";
    const s1 = await saveProjectHandler(d)(call("PUT", `/api/thesis-projects/${id}`, c, { data, version: 1 }), id);
    expect(s1.status).toBe(200);
    expect(await s1.json()).toEqual({ version: 2 });
    const stale = await saveProjectHandler(d)(call("PUT", `/api/thesis-projects/${id}`, c, { data, version: 1 }), id);
    expect(stale.status).toBe(409);
    expect((await saveProjectHandler(d)(call("PUT", `/api/thesis-projects/${id}`, c, { data: { nope: 1 }, version: 2 }), id)).status).toBe(400);
    const got = (await (await getProjectHandler(d)(call("GET", `/api/thesis-projects/${id}`, c), id)).json()) as { title: string; version: number };
    expect(got).toMatchObject({ title: "Mi tesis", version: 2 });
    const other = await signUp(d, "o@x.org");
    expect((await getProjectHandler(d)(call("GET", `/api/thesis-projects/${id}`, other), id)).status).toBe(404);
    expect((await saveProjectHandler(d)(call("PUT", `/api/thesis-projects/${id}`, other, { data, version: 2 }), id)).status).toBe(404);
    expect((await deleteProjectHandler(d)(call("DELETE", `/api/thesis-projects/${id}`, other), id)).status).toBe(404);
    expect((await deleteProjectHandler(d)(call("DELETE", `/api/thesis-projects/${id}`, c), id)).status).toBe(200);
  });

  it("borrador con IA: se encola, se ejecuta y no inventa referencias", async () => {
    const { d, queued } = makeDeps();
    const c = await signUp(d, "r@x.org");
    const { id } = (await (await createProjectHandler(d)(call("POST", "/api/thesis-projects", c, {}))).json()) as { id: string };
    const data = emptyProject();
    data.config.titulo = "PD-L1";
    data.secs = sectionsFromTemplate("medica");
    data.refs = [REF];
    await saveProjectHandler(d)(call("PUT", `/api/thesis-projects/${id}`, c, { data, version: 1 }), id);
    const sec = data.secs[2]!;
    // Sección no guardada → 400; guardada → 202 y trabajo "draft:<id>".
    expect((await createDraftHandler(d)(call("POST", `/api/thesis-projects/${id}/drafts`, c, { sectionId: "no-existe" }), id)).status).toBe(400);
    const r = await createDraftHandler(d)(call("POST", `/api/thesis-projects/${id}/drafts`, c, { sectionId: sec.id, length: "breve", tone: "formal", points: "incluir epidemiología" }), id);
    expect(r.status).toBe(202);
    const { id: draftId } = (await r.json()) as { id: string };
    expect(queued).toEqual([`${DRAFT_JOB_PREFIX}${draftId}`]);
    const llm = fakeLLM();
    await runDraft(draftId, { drafts: d.repos.thesisDrafts, projects: d.repos.thesisProjects, llm });
    const got = (await (await getDraftHandler(d)(call("GET", `/api/thesis-drafts/${draftId}`, c), draftId)).json()) as { status: string; text: string; notes: string[] };
    expect(got.status).toBe("COMPLETED");
    expect(got.text).toContain("[CITAR: prevalencia]");
    expect(llm.calls[0]!.instructions).toContain("NO inventes referencias");
    expect(llm.calls[0]!.input).toContain("[1] Pérez A, López B. PD-L1 en cáncer gástrico.");
    expect(llm.calls[0]!.input).toContain("incluir epidemiología");
    const other = await signUp(d, "x@x.org");
    expect((await getDraftHandler(d)(call("GET", `/api/thesis-drafts/${draftId}`, other), draftId)).status).toBe(404);
    // Sin IA conectada → 503 con mensaje claro.
    const noAi = makeDeps(false);
    const c2 = await signUp(noAi.d, "n@x.org");
    const { id: id2 } = (await (await createProjectHandler(noAi.d)(call("POST", "/api/thesis-projects", c2, {}))).json()) as { id: string };
    expect((await createDraftHandler(noAi.d)(call("POST", `/api/thesis-projects/${id2}/drafts`, c2, { sectionId: "x" }), id2)).status).toBe(503);
  });

  it("el estilo de cita cambia la regla de citación del borrador", () => {
    const p = emptyProject();
    p.secs = sectionsFromTemplate("imryd");
    p.config.citas = "APA 7";
    expect(draftPrompt(p, p.secs[3]!, { length: "media", tone: "formal", points: "" }).instructions).toContain("autor-año");
    expect(progress({ ...p, done: [p.secs[0]!.id, "huérfano"] })).toMatchObject({ total: 16, done: 1, pct: 6 });
  });
});

describe("exportación a Word", () => {
  it("genera un .docx con portada, logo, secciones, pendientes y referencias numeradas", async () => {
    const p = emptyProject();
    Object.assign(p.config, { titulo: "Expresión de PD-L1", autor: "Dra. Ana Ruiz", inst: "Hospital General León", carrera: "Anatomía Patológica", director: "Dr. Samnir Enríquez", ciudad: "León, Gto.", resumen: "Resumen **breve**.", keywords: "PD-L1; estómago", logo: true });
    p.secs = sectionsFromTemplate("patologia");
    p.text[p.secs[2]!.id] = "Texto del marco teórico [1].\n\nSegundo párrafo con _cursiva_.";
    p.refs = [REF];
    const bytes = await renderThesisDocx(p);
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml.includes("Expresión de PD-L1")).toBe(true);
    expect(xml.includes("HOSPITAL GENERAL LEÓN")).toBe(true);
    expect(xml.includes("II. Marco teórico y antecedentes")).toBe(true);
    expect(xml.includes("[Pendiente de redacción]")).toBe(true);
    expect(xml.includes("1. ")).toBe(true);
    expect(xml.includes("Rev Med Mex")).toBe(true);
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/"))).toBe(true);
    expect(xml.includes(">Portada<")).toBe(false); // la sección PORTADA no se repite en el cuerpo
  });

  it("la exportación respeta la propiedad", async () => {
    const { d } = makeDeps();
    const a = await signUp(d, "a1@x.org");
    const { id } = (await (await createProjectHandler(d)(call("POST", "/api/thesis-projects", a, {}))).json()) as { id: string };
    const res = await exportProjectHandler(d)(call("GET", `/api/thesis-projects/${id}/export`, a), id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("wordprocessingml");
    const b = await signUp(d, "b1@x.org");
    expect((await exportProjectHandler(d)(call("GET", `/api/thesis-projects/${id}/export`, b), id)).status).toBe(404);
  });
});
