// API del evaluador de temas de tesis. Mensajes al usuario en español.
import { z } from "zod";
import { apiError, isSameOrigin, json } from "@/server/http";
import { extractProtocolText, MAX_PROTOCOL_BYTES } from "@/server/thesis/protocol";
import { THESIS_JOB_PREFIX } from "@/server/thesis/run";
import type { ThesisInput } from "@/types/thesis";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : null));

export const thesisFormSchema = z.object({
  title: z.string().trim().min(10, "Escribe un título de al menos 10 caracteres.").max(300, "Máximo 300 caracteres."),
  question: z.string().trim().min(15, "Escribe la pregunta de investigación (al menos 15 caracteres).").max(1500, "Máximo 1500 caracteres."),
  objective: z.string().trim().min(15, "Escribe el objetivo general (al menos 15 caracteres).").max(1500, "Máximo 1500 caracteres."),
  population: opt(800),
  design: opt(100),
  setting: opt(300),
  expectedSample: opt(200),
  timeframe: opt(200),
  specialty: opt(100),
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

/** POST /api/thesis — formulario multipart con archivo de protocolo opcional. */
export const createThesisHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Alcanzaste el límite de evaluaciones por hora. Intenta más tarde.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_PROTOCOL_BYTES + 200_000) return apiError(413, "El protocolo supera 4 MB.", "too_large");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError(400, "No se pudo leer el formulario.", "validation");
  }
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = thesisFormSchema.safeParse(raw);
  if (!parsed.success) return apiError(400, parsed.error.issues[0]?.message ?? "Revisa los campos del formulario.", "validation");

  let protocolText: string | null = null;
  let protocolFileName: string | null = null;
  const file = form.get("protocol");
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.size > MAX_PROTOCOL_BYTES) return apiError(413, "El protocolo supera 4 MB.", "too_large");
    const r = await extractProtocolText(new Uint8Array(await file.arrayBuffer()), file.name, d.env.MAX_PDF_PAGES);
    if (!r.ok) return apiError(400, r.message, "invalid_pdf");
    protocolText = r.text;
    protocolFileName = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 200);
  }

  const input: ThesisInput = { ...parsed.data, protocolText, protocolFileName };
  const { id } = await d.repos.theses.create(userId, input, { modelProvider: d.llmInfo?.provider ?? null, modelName: d.llmInfo?.model ?? null });
  await d.jobs.enqueue(`${THESIS_JOB_PREFIX}${id}`, { origin: new URL(req.url).origin });
  return withCookie(json({ id }, { status: 202 }), g.auth.setCookie);
};

/** GET /api/thesis/:id/status */
export const thesisStatusHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, false);
  if (g.error) return g.error;
  const t = await d.repos.theses.findForUser(id, g.auth.session.user.id);
  if (!t) return apiError(404, "No se encontró la evaluación.", "not_found");
  return withCookie(json({ id, status: t.status, errorMessage: t.errorMessage }), g.auth.setCookie);
};

/** POST /api/thesis/:id/retry — solo evaluaciones fallidas. */
export const thesisRetryHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const g = await guard(req, d, true);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Demasiados intentos. Intenta más tarde.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });
  const t = await d.repos.theses.findForUser(id, userId);
  if (!t) return apiError(404, "No se encontró la evaluación.", "not_found");
  if (t.status !== "FAILED") return apiError(409, "Solo se puede reintentar una evaluación fallida.", "conflict");
  await d.repos.theses.systemSetStatus(id, "QUEUED", { errorMessage: null });
  await d.jobs.enqueue(`${THESIS_JOB_PREFIX}${id}`, { origin: new URL(req.url).origin });
  return withCookie(json({ ok: true }, { status: 202 }), g.auth.setCookie);
};
