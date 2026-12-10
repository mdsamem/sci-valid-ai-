// API del redactor de tesis (TesisLab Pro integrado). Mensajes en español.
import { z } from "zod";
import { apiError, isSameOrigin, json } from "@/server/http";
import { DRAFT_JOB_PREFIX } from "@/server/thesis/draft";
import { renderThesisDocx } from "@/server/thesis/docx";
import { CITATION_STYLES, emptyProject, newId, sectionsFromTemplate, type ThesisProjectData, type ThesisRef } from "@/lib/thesis-writer";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";

const MAX_BYTES = 3 * 1024 * 1024;
const s = (max: number) => z.string().max(max).default("");

export const projectDataSchema = z.object({
  config: z.object({
    titulo: s(400), autor: s(200), inst: s(300), carrera: s(200), facultad: s(200), director: s(300), anio: s(20), ciudad: s(120),
    citas: z.enum(CITATION_STYLES).default("Vancouver"), enfoque: s(60), tipo: s(60), disenio: s(80), keywords: s(500),
    resumen: s(8000), abstract: s(8000), logo: z.boolean().default(false),
  }),
  template: z.string().max(40).nullable().default(null),
  secs: z.array(z.object({ id: z.string().min(1).max(60), tag: s(40), label: z.string().min(1).max(200), instr: s(3000) })).max(80),
  text: z.record(z.string().max(60), z.string().max(400_000)),
  done: z.array(z.string().max(60)).max(80),
  refs: z
    .array(
      z.object({
        id: z.string().min(1).max(60), tipo: z.enum(["articulo", "libro", "capitulo", "tesis", "web", "informe", "otro"]).default("articulo"),
        anio: s(20), autores: s(2000), titulo: s(1000), fuente: s(500), vols: s(200), doi: s(500), pmid: z.string().max(20).optional(),
      }),
    )
    .max(800),
});

const withCookie = (res: Response, setCookie?: string) => {
  if (setCookie) res.headers.append("Set-Cookie", setCookie);
  return res;
};
async function guard(req: Request, d: AppDeps, mutating: boolean) {
  const auth = await authenticate(req, d);
  if (!auth) return { error: apiError(401, "Tu sesión expiró. Vuelve a iniciar sesión.", "unauthorized") };
  if (mutating && !isSameOrigin(req, d.env.APP_URL)) return { error: apiError(403, "Origen de la petición no válido.", "forbidden") };
  return { auth };
}
const titleOf = (data: ThesisProjectData) => data.config.titulo.trim().slice(0, 300) || "Tesis sin título";

/** "Pérez A, López B. Título. Revista. 2021." → campos editables (aproximado). */
export function refFromCitation(c: { citation: string; year?: number; doi?: string; pmid?: string }): ThesisRef {
  const parts = c.citation.split(/\.\s+/).map((x) => x.trim()).filter(Boolean);
  return {
    id: newId("ref"), tipo: "articulo", anio: c.year ? String(c.year) : "",
    autores: (parts[0] ?? "").replace(/, et al$/, "").replace(/,\s*/g, "; "),
    titulo: parts[1] ?? c.citation, fuente: parts[2] ?? "", vols: "", doi: c.doi ?? "", pmid: c.pmid,
  };
}

/** POST /api/thesis-projects — vacío o a partir de un tema ya evaluado. */
export const createProjectHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const body = (await req.json().catch(() => ({}))) as { evaluationId?: unknown };
  const data = emptyProject();
  let evaluationId: string | null = null;

  if (typeof body.evaluationId === "string" && body.evaluationId) {
    const ev = await d.repos.theses.findForUser(body.evaluationId, userId);
    if (!ev) return apiError(404, "No se encontró la evaluación del tema.", "not_found");
    evaluationId = ev.id;
    const pathology = /patol[oó]g/i.test(`${ev.specialty ?? ""} ${ev.title}`);
    data.template = pathology ? "patologia" : "medica";
    data.secs = sectionsFromTemplate(data.template);
    data.config.titulo = ev.title;
    data.config.carrera = ev.specialty ?? "";
    data.config.disenio = ev.result?.methodology.recommendedDesign ?? ev.design ?? "";
    const find = (re: RegExp) => data.secs.find((x) => re.test(x.label));
    const problem = find(/planteamiento/i);
    if (problem) data.text[problem.id] = [`**Pregunta de investigación:** ${ev.result?.pico.reformulatedQuestion ?? ev.question}`, ev.result ? `P: ${ev.result.pico.population}. I: ${ev.result.pico.intervention}. C: ${ev.result.pico.comparison}. O: ${ev.result.pico.outcome}.` : ""].filter(Boolean).join("\n\n");
    const objectives = find(/objetivo/i);
    if (objectives) data.text[objectives.id] = `**Objetivo general:** ${ev.objective}`;
    const methods = find(/material y métodos|metodolog/i);
    if (methods && ev.result) {
      const m = ev.result.methodology;
      data.text[methods.id] = [`**Diseño sugerido:** ${m.recommendedDesign}. ${m.justification}`, `**Variables clave:** ${m.variables.join("; ")}.`, `**Análisis estadístico sugerido:** ${m.analysis}`, `**Tamaño de muestra:** ${m.sampleSizeNote}`].join("\n\n");
    }
    // Referencias REALES de la búsqueda en PubMed de la evaluación.
    data.refs = (ev.result?.literature.references ?? []).map((r) => refFromCitation({ citation: r.citation, year: r.year, doi: r.doi, pmid: r.pmid }));
  }
  const { id } = await d.repos.thesisProjects.create(userId, { title: titleOf(data), data, evaluationId });
  return withCookie(json({ id }, { status: 201 }), g.auth.setCookie);
};

export const getProjectHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, false);
  if (g.error) return g.error;
  const p = await d.repos.thesisProjects.findForUser(id, g.auth.session.user.id);
  if (!p) return apiError(404, "No se encontró la tesis.", "not_found");
  return withCookie(json({ id: p.id, title: p.title, data: p.data, version: p.version, updatedAt: p.updatedAt }), g.auth.setCookie);
};

/** PUT — guarda el documento completo con control de versión (409 si otra pestaña guardó antes). */
export const saveProjectHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return apiError(413, "La tesis es demasiado grande para guardarse de una vez (más de 3 MB).", "too_large");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return apiError(400, "Datos no válidos.", "validation");
  }
  const version = (body as { version?: unknown })?.version;
  const parsed = projectDataSchema.safeParse((body as { data?: unknown })?.data);
  if (!parsed.success || typeof version !== "number") return apiError(400, "Datos de la tesis no válidos.", "validation");
  const data = parsed.data as ThesisProjectData;
  const r = await d.repos.thesisProjects.save(id, g.auth.session.user.id, { title: titleOf(data), data, version });
  if (r === null) return apiError(404, "No se encontró la tesis.", "not_found");
  if (r === "conflict") return apiError(409, "La tesis se modificó en otra pestaña o equipo. Recarga la página para ver la versión más reciente.", "conflict");
  return withCookie(json({ version: r.version }), g.auth.setCookie);
};

export const deleteProjectHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const ok = await d.repos.thesisProjects.delete(id, g.auth.session.user.id);
  return ok ? withCookie(json({ ok: true }), g.auth.setCookie) : apiError(404, "No se encontró la tesis.", "not_found");
};

const draftBody = z.object({
  sectionId: z.string().min(1).max(60),
  length: z.enum(["breve", "media", "extensa"]).default("media"),
  tone: z.enum(["formal", "tecnico", "descriptivo"]).default("formal"),
  points: z.string().max(1500).default(""),
});

/** POST /api/thesis-projects/:id/drafts — encola un borrador de sección con IA. */
export const createDraftHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  if (!d.llmConnected) return apiError(503, "No hay un modelo de IA conectado en el servidor.", "not_implemented");
  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Alcanzaste el límite de borradores por hora. Intenta más tarde.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });
  const parsed = draftBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Petición no válida.", "validation");
  const p = await d.repos.thesisProjects.findForUser(id, userId);
  if (!p) return apiError(404, "No se encontró la tesis.", "not_found");
  if (!p.data.secs.some((x) => x.id === parsed.data.sectionId)) return apiError(400, "Guarda la tesis antes de pedir el borrador (la sección no está guardada).", "validation");
  const { sectionId, ...options } = parsed.data;
  const draft = await d.repos.thesisDrafts.create({ projectId: id, userId, sectionId, options });
  await d.jobs.enqueue(`${DRAFT_JOB_PREFIX}${draft.id}`, { origin: new URL(req.url).origin });
  return withCookie(json({ id: draft.id }, { status: 202 }), g.auth.setCookie);
};

export const getDraftHandler = (d: AppDeps) => async (req: Request, draftId: string) => {
  const g = await guard(req, d, false);
  if (g.error) return g.error;
  const r = await d.repos.thesisDrafts.findForUser(draftId, g.auth.session.user.id);
  if (!r) return apiError(404, "No se encontró el borrador.", "not_found");
  return withCookie(json({ id: r.id, status: r.status, text: r.text, notes: r.notes, errorMessage: r.errorMessage, sectionId: r.sectionId }), g.auth.setCookie);
};

export const exportProjectHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, false);
  if (g.error) return g.error;
  const p = await d.repos.thesisProjects.findForUser(id, g.auth.session.user.id);
  if (!p) return apiError(404, "No se encontró la tesis.", "not_found");
  const bytes = await renderThesisDocx(p.data);
  const name = (p.title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "tesis") + ".docx";
  return new Response(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
};
