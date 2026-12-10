// Evaluador de temas de tesis: protocolo (PDF/Word), literatura real,
// puntuación determinista, ejecución completa con IA simulada y API.
import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { LLMError, type LLMProvider, type LLMRequest } from "@/server/ai/types";
import { createMemoryRateLimiter } from "@/server/auth/rate-limit";
import { getEnv } from "@/server/config/env";
import { registerHandler } from "@/server/handlers/auth";
import type { AppDeps } from "@/server/handlers/deps";
import { createThesisHandler, thesisRetryHandler, thesisStatusHandler } from "@/server/handlers/thesis";
import { createBackgroundHandler } from "@/server/jobs/background";
import { signJobToken } from "@/server/jobs/token";
import type { Literature } from "@/server/literature/service";
import type { LiteratureRecord } from "@/server/literature/types";
import { inspectPdf } from "@/server/pdf/inspect";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { buildQuery, searchThesisLiterature } from "@/server/thesis/literature";
import { docxXmlToText, extractProtocolText, readZipEntry } from "@/server/thesis/protocol";
import { runThesis, THESIS_JOB_PREFIX } from "@/server/thesis/run";
import { scoreThesis } from "@/server/thesis/scoring";
import type { ThesisInput } from "@/types/thesis";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const FIX = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures");
const APP = "https://scivalid.example.org";

const INPUT: ThesisInput = {
  title: "Expresión de PD-L1 en carcinoma gástrico y su relación con el estadio",
  question: "¿Se asocia la expresión de PD-L1 con el estadio clínico en carcinoma gástrico?",
  objective: "Determinar la asociación entre PD-L1 y estadio en carcinoma gástrico.",
  population: "Gastrectomías 2019-2024", design: "Transversal analítico", setting: "Hospital General",
  expectedSample: "80 casos", timeframe: "18 meses", specialty: "Anatomía Patológica", protocolText: null, protocolFileName: null,
};

function rec(i: number, review = false): LiteratureRecord {
  return {
    source: "PUBMED", sourceId: String(1000 + i), pmid: String(1000 + i), title: review ? `PD-L1 in gastric cancer: a systematic review ${i}` : `Study ${i} on PD-L1`,
    authors: ["Pérez A", "López B"], journal: "J Path", year: 2020 + (i % 5), url: `https://pubmed.ncbi.nlm.nih.gov/${1000 + i}/`,
    publicationTypes: review ? ["Systematic Review"] : ["Journal Article"], retrievedAt: new Date().toISOString(),
  };
}

function fakeLit(opts: { counts?: (t: string) => number; fail?: boolean } = {}) {
  const terms: string[] = [];
  const lit = {
    async pubmedCount(t: string) {
      terms.push(t);
      if (opts.fail) throw new Error("down");
      return opts.counts ? opts.counts(t) : t.includes("systematic") ? 4 : t.includes("[dp]") ? 30 : 120;
    },
    async pubmedSearch(_t: string, limit: number, sr?: boolean) {
      if (opts.fail) throw new Error("down");
      return sr ? [rec(1, true), rec(2, true)].slice(0, limit) : [rec(2, true), rec(3), rec(4)].slice(0, limit);
    },
    async epmcSearch() {
      return [{ ...rec(9), source: "EUROPE_PMC" as const }];
    },
  } as unknown as Literature;
  return { lit, terms };
}

const PLAN = {
  summary: "Tema sobre PD-L1 en cáncer gástrico.",
  pico: { population: "Pacientes con carcinoma gástrico", intervention: "Expresión de PD-L1", comparison: "Sin expresión", outcome: "Estadio clínico", reformulatedQuestion: "¿PD-L1 se asocia con estadio?" },
  searchConcepts: ["PD-L1", "gastric cancer", "stage"],
};
const finer = (s: Partial<Record<string, number | null>> = {}) =>
  ["FACTIBLE", "INTERESANTE", "NOVEDOSO", "ETICO", "RELEVANTE"].map((key) => ({ key, score: key in s ? s[key]! : 80, rationale: "Justificación." }));
const EVAL = (over: Record<string, unknown> = {}) => ({
  finer: finer(),
  novelty: { statement: "Hay revisiones previas.", relatedRefs: [{ ref: "R1", note: "Revisión sistemática previa." }] },
  feasibility: [{ aspect: "Número de casos", status: "VERDE", comment: "Suficientes." }],
  methodology: { recommendedDesign: "Transversal analítico", justification: "Adecuado.", variables: ["PD-L1 (CPS)"], biases: [{ bias: "Selección", mitigation: "Casos consecutivos" }], analysis: "Chi cuadrada.", sampleSizeNote: "Usar prevalencia previa." },
  pros: ["Relevante"], cons: ["Costo de IHQ"], redFlags: [], suggestions: ["Definir CPS"], alternativeQuestions: ["¿PD-L1 y supervivencia?"],
  ...over,
});

function fakeLLM(evalOut: unknown | (() => never)): LLMProvider & { calls: LLMRequest[] } {
  const calls: LLMRequest[] = [];
  return {
    id: "anthropic", model: "claude-sonnet-5-5", calls,
    async complete(req) {
      calls.push(req);
      if (req.schemaName === "thesis_plan") return { output: PLAN, model: "m" };
      if (typeof evalOut === "function") (evalOut as () => never)();
      return { output: evalOut, model: "m" };
    },
  };
}

describe("protocolo: PDF y Word", () => {
  it("lee el texto de un .docx (zip deflate) y rechaza otros formatos", async () => {
    const zip = new JSZip();
    const para = "<w:p><w:r><w:t>Planteamiento del problema &amp; justificación</w:t></w:r></w:p>";
    zip.file("word/document.xml", `<?xml version="1.0"?><w:document><w:body>${para.repeat(20)}</w:body></w:document>`);
    zip.file("[Content_Types].xml", "<Types/>");
    const bytes = new Uint8Array(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
    expect(readZipEntry(bytes, "word/document.xml")?.includes("Planteamiento")).toBe(true);
    const r = await extractProtocolText(bytes, "protocolo.docx");
    expect(r.ok && r.text.startsWith("Planteamiento del problema & justificación")).toBe(true);
    expect((await extractProtocolText(bytes, "protocolo.zip")).ok).toBe(false);
    expect((await extractProtocolText(new TextEncoder().encode("hola"), "a.txt")).ok).toBe(false);
    expect(docxXmlToText("<w:p><w:t>a</w:t><w:tab/><w:t>b</w:t></w:p>")).toBe("a\tb\n");
  });

  it("lee un PDF real y rechaza un PDF con JavaScript", async () => {
    const ok = await extractProtocolText(new Uint8Array(readFileSync(path.join(FIX, "papers/rct.pdf"))), "p.pdf");
    expect(ok.ok).toBe(true);
    const js = await extractProtocolText(new Uint8Array(readFileSync(path.join(FIX, "js.pdf"))), "p.pdf");
    expect(js.ok).toBe(false);
  });
});

describe("literatura real para la novedad", () => {
  it("cuenta resultados, revisiones y últimos 5 años; numera referencias sin duplicados", async () => {
    const { lit, terms } = fakeLit();
    const r = await searchThesisLiterature(lit, ["PD-L1", "gastric (cancer)", "stage"], new Date("2026-12-10"));
    expect(r.query).toBe("(PD-L1) AND (gastric cancer) AND (stage)");
    expect([r.total, r.lastFiveYears, r.systematicReviews]).toEqual([120, 30, 4]);
    expect(terms.some((t) => t.includes("2022:3000[dp]"))).toBe(true);
    expect(r.references.map((x) => x.ref)).toEqual(["R1", "R2", "R3", "R4"]); // rec(2) duplicado se omite
    expect(r.references[0]!.isReview).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it("si la combinación da 0, relaja a 2 conceptos; si PubMed falla, lo informa y usa Europe PMC", async () => {
    const relaxed = await searchThesisLiterature(fakeLit({ counts: (t) => (t.includes("(stage)") ? 0 : 50) }).lit, ["PD-L1", "gastric cancer", "stage"]);
    expect(relaxed.query).toBe("(PD-L1) AND (gastric cancer)");
    const down = await searchThesisLiterature(fakeLit({ fail: true }).lit, ["a b", "c d"]);
    expect(down.total).toBe(null);
    expect(down.errors).toEqual(["PubMed"]);
    expect(down.references[0]!.source).toBe("EUROPE_PMC");
    expect(buildQuery(["", "x"])).toBe("");
  });
});

describe("puntuación y veredicto deterministas", () => {
  it("pondera FINER y aplica las reglas de alerta", () => {
    expect(scoreThesis({ finer: finer() as never, redFlags: [] })).toMatchObject({ overall: 80, verdict: "RECOMENDADO" });
    expect(scoreThesis({ finer: finer({ FACTIBLE: 60, RELEVANTE: 60 }) as never, redFlags: [] }).verdict).toBe("RECOMENDADO_CON_AJUSTES");
    expect(scoreThesis({ finer: finer({ ETICO: 30 }) as never, redFlags: [] }).verdict).toBe("REPLANTEAR");
    expect(scoreThesis({ finer: finer({ FACTIBLE: 20 }) as never, redFlags: [] }).verdict).toBe("REPLANTEAR");
    expect(scoreThesis({ finer: finer() as never, redFlags: [{ issue: "x", severity: "ALTA", category: "METODOLOGIA" }] }).verdict).toBe("RECOMENDADO_CON_AJUSTES");
    expect(scoreThesis({ finer: finer({ FACTIBLE: 30, INTERESANTE: 30, NOVEDOSO: 30, ETICO: 50, RELEVANTE: 30 }) as never, redFlags: [] }).verdict).toBe("NO_RECOMENDADO");
    expect(scoreThesis({ finer: finer({ NOVEDOSO: null, ETICO: null }) as never, redFlags: [] })).toMatchObject({ overall: null, verdict: null });
  });
});

describe("ejecución completa", () => {
  async function setup() {
    const repos = createMemoryRepositories();
    const u = await repos.users.create({ name: "R", email: "r@x.org", passwordHash: "h", institution: null });
    const { id } = await repos.theses.create(u.id, INPUT, { modelProvider: "anthropic", modelName: "m" });
    return { repos, id, userId: u.id };
  }

  it("plan → PubMed → evaluación → veredicto; solo referencias reales", async () => {
    const { repos, id, userId } = await setup();
    const llm = fakeLLM(EVAL({ novelty: { statement: "x", relatedRefs: [{ ref: "R1", note: "ok" }] } }));
    await runThesis(id, { theses: repos.theses, llm, literature: fakeLit().lit, now: () => new Date("2026-12-10") });
    const t = (await repos.theses.findForUser(id, userId))!;
    expect(t.status).toBe("COMPLETED");
    expect(t.verdict).toBe("RECOMENDADO");
    expect(t.overallScore).toBe(80);
    expect(t.result!.feasibility[0]!.status).toBe("VERDE");
    expect(t.result!.literature.total).toBe(120);
    expect(t.result!.novelty.relatedRefs).toEqual([{ ref: "R1", note: "ok" }]);
    // La evaluación recibió la literatura real y pidió el texto en español.
    expect(llm.calls[1]!.input.includes("[R1]")).toBe(true);
    expect(llm.calls[1]!.instructions.includes("Spanish")).toBe(true);
    expect((llm.calls[1]!.schema as { properties: { novelty: { properties: { relatedRefs: { items: { properties: { ref: { enum: string[] } } } } } } } }).properties.novelty.properties.relatedRefs.items.properties.ref.enum).toEqual(["R1", "R2", "R3", "R4"]);
  });

  it("sin IA o con clave rechazada: FAILED con mensaje claro en español", async () => {
    const a = await setup();
    await runThesis(a.id, { theses: a.repos.theses, literature: fakeLit().lit });
    expect((await a.repos.theses.systemGet(a.id))!.errorMessage).toContain("No hay un modelo de IA conectado");
    const b = await setup();
    await runThesis(b.id, { theses: b.repos.theses, llm: fakeLLM(() => { throw new LLMError("rejected", "auth", false); }), literature: fakeLit().lit });
    const t = (await b.repos.theses.systemGet(b.id))!;
    expect(t.status).toBe("FAILED");
    expect(t.errorMessage).toContain("ANTHROPIC_API_KEY");
  });

  it("criterio FINER repetido u omitido: no pasa la validación", async () => {
    const { repos, id } = await setup();
    const bad = EVAL({ finer: finer().slice(0, 4) });
    await runThesis(id, { theses: repos.theses, llm: fakeLLM(bad), literature: fakeLit().lit });
    expect((await repos.theses.systemGet(id))!.errorMessage).toContain("did not pass validation");
  });
});

describe("API de temas de tesis", () => {
  function makeDeps() {
    const queued: string[] = [];
    const d: AppDeps = {
      repos: createMemoryRepositories(),
      env: getEnv({ NODE_ENV: "test", APP_URL: APP }),
      storage: createLocalStorage(mkdtempSync(path.join(tmpdir(), "thesis-"))),
      inspectPdf, llmConnected: true, llmInfo: { provider: "anthropic", model: "claude-sonnet-5-5" },
      jobs: { enqueue: (id) => void queued.push(id) },
      limiters: { login: createMemoryRateLimiter(5, 1e5), register: createMemoryRateLimiter(9, 1e5), upload: createMemoryRateLimiter(9, 1e5), lookup: createMemoryRateLimiter(5, 1e5) },
    };
    return { d, queued };
  }
  async function signUp(d: AppDeps, email: string) {
    const res = await registerHandler(d)(new Request(APP + "/api/register", { method: "POST", headers: { "content-type": "application/json", origin: APP }, body: JSON.stringify({ name: "Residente", email, password: "residencia2026" }) }));
    return res.headers.get("set-cookie")!.split(";")[0]!;
  }
  const formReq = (cookie: string, fields: Record<string, string>, file?: File) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.append(k, v);
    if (file) f.append("protocol", file);
    return new Request(APP + "/api/thesis", { method: "POST", headers: { cookie, origin: APP }, body: f });
  };

  it("crea la evaluación (con protocolo PDF), la encola como thesis:<id> y respeta la propiedad", async () => {
    const { d, queued } = makeDeps();
    const ana = await signUp(d, "ana@x.org");
    const pdf = new File([readFileSync(path.join(FIX, "papers/rct.pdf"))], "protocolo.pdf", { type: "application/pdf" });
    const res = await createThesisHandler(d)(formReq(ana, { title: INPUT.title, question: INPUT.question, objective: INPUT.objective, design: "Transversal analítico" }, pdf));
    expect(res.status).toBe(202);
    const { id } = (await res.json()) as { id: string };
    expect(queued).toEqual([`${THESIS_JOB_PREFIX}${id}`]);
    const user = await d.repos.users.findByEmail("ana@x.org");
    const t = (await d.repos.theses.findForUser(id, user!.id))!;
    expect(t.protocolFileName).toBe("protocolo.pdf");
    expect((t.protocolText ?? "").length > 200).toBe(true);
    expect(t.population).toBe(null);

    const bob = await signUp(d, "bob@x.org");
    const st = (c: string) => thesisStatusHandler(d)(new Request(`${APP}/api/thesis/${id}/status`, { headers: { cookie: c } }), id);
    expect((await st(ana)).status).toBe(200);
    expect((await st(bob)).status).toBe(404);

    const retry = (c: string) => thesisRetryHandler(d)(new Request(`${APP}/api/thesis/${id}/retry`, { method: "POST", headers: { cookie: c, origin: APP } }), id);
    expect((await retry(ana)).status).toBe(409);
    await d.repos.theses.systemSetStatus(id, "FAILED", { errorMessage: "x" });
    expect((await retry(bob)).status).toBe(404);
    expect((await retry(ana)).status).toBe(202);
    expect(queued).toHaveLength(2);
  });

  it("valida en español y rechaza archivos no permitidos", async () => {
    const { d } = makeDeps();
    const c = await signUp(d, "c@x.org");
    const short = await createThesisHandler(d)(formReq(c, { title: "Corto", question: INPUT.question, objective: INPUT.objective }));
    expect(short.status).toBe(400);
    expect(((await short.json()) as { error: string }).error).toContain("título");
    const txt = new File(["hola"], "a.txt", { type: "text/plain" });
    const bad = await createThesisHandler(d)(formReq(c, { title: INPUT.title, question: INPUT.question, objective: INPUT.objective }, txt));
    expect(bad.status).toBe(400);
  });

  it("la función de fondo acepta trabajos thesis:<id> firmados", async () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const id = `${THESIS_JOB_PREFIX}ckabcdefghijklmnop12`;
    const ts = Math.floor(now.getTime() / 1000);
    const ran: string[] = [];
    const handler = createBackgroundHandler(() => ({ secret: "s".repeat(40), claim: async () => true, release: async () => {}, run: async (x) => void ran.push(x), now: () => now }));
    const res = await handler(new Request("https://x/f", { method: "POST", headers: { "x-sci-job": `${ts}.${signJobToken("s".repeat(40), id, ts)}` }, body: JSON.stringify({ analysisId: id }) }));
    expect(res.status).toBe(204);
    expect(ran).toEqual([id]);
  });
});
