// Handlers de subida y estado.
import { randomUUID } from "node:crypto";
import { apiError, isSameOrigin, json } from "@/server/http";
import { PIPELINE_VERSION, SCORING_VERSION } from "@/server/pipeline/runAnalysis";
import { paperStorageKey } from "@/server/storage/types";
import { checkPdfMeta, checkPdfSignature } from "@/lib/validation/upload";
import { ANALYSIS_STEPS } from "@/types/analysis";
import type { AnalysisStatusResponse, UploadResponse } from "@/types/api";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";

const MULTIPART_OVERHEAD = 64 * 1024;

const withCookie = (res: Response, setCookie?: string) => {
  if (setCookie) res.headers.append("Set-Cookie", setCookie);
  return res;
};

export const uploadHandler = (d: AppDeps) => async (req: Request) => {
  const auth = await authenticate(req, d);
  if (!auth) return apiError(401, "Your session has expired. Please sign in again.", "unauthorized");
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  const userId = auth.session.user.id;

  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Upload limit reached. Try again later.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });

  const maxBytes = d.env.MAX_PDF_SIZE_MB * 1024 * 1024;
  // Rechazo temprano por cabecera, antes de leer el cuerpo.
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes + MULTIPART_OVERHEAD) return apiError(413, `The file is larger than ${d.env.MAX_PDF_SIZE_MB} MB.`, "too_large");
  if (!req.headers.get("content-type")?.includes("multipart/form-data")) return apiError(400, "Expected a file upload.", "validation");

  let file: File;
  try {
    const form = await req.formData();
    const entry = form.get("file");
    if (!(entry instanceof File)) return apiError(400, "No file received.", "validation");
    file = entry;
  } catch {
    return apiError(400, "The upload could not be read.", "validation");
  }

  const meta = checkPdfMeta(file, d.env.MAX_PDF_SIZE_MB);
  if (!meta.ok) return apiError(meta.code === "size" ? 413 : 400, meta.message, meta.code === "size" ? "too_large" : "invalid_pdf");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > maxBytes) return apiError(413, `The file is larger than ${d.env.MAX_PDF_SIZE_MB} MB.`, "too_large");
  const sig = checkPdfSignature(bytes.subarray(0, 1024));
  if (!sig.ok) return apiError(400, sig.message, "invalid_pdf");

  const out = await ingestPdf(d, userId, bytes, file.name, new URL(req.url).origin);
  return withCookie(out, auth.setCookie);
};

/**
 * Paso común a la subida multipart y a la directa: inspección de seguridad,
 * deduplicación, guardado con nombre propio, alta del análisis y encolado.
 * `bytes` ya pasó los límites de tamaño y la firma %PDF.
 */
export async function ingestPdf(d: AppDeps, userId: string, bytes: Uint8Array, originalName: string, origin?: string): Promise<Response> {
  const inspection = await d.inspectPdf(bytes, { maxPages: d.env.MAX_PDF_PAGES });
  if (!inspection.ok) return apiError(400, inspection.message, "invalid_pdf");

  const existing = await d.repos.analyses.findPaperBySha(userId, inspection.sha256);
  if (existing?.analysisId) {
    const status = await d.repos.analyses.findStatus(existing.analysisId, userId);
    // Volver a subir un artículo cuyo análisis falló lo reanuda (p. ej. tras corregir la clave de IA).
    if (status!.analysis.status === "FAILED") await requeue(d, existing.analysisId, origin);
    return json<UploadResponse>({ analysisId: existing.analysisId, mode: status!.analysis.mode, duplicate: true });
  }

  // Nombre de almacenamiento propio: el nombre original nunca toca el disco.
  const key = paperStorageKey(userId, randomUUID());
  await d.storage.put(key, bytes, "application/pdf");

  let created;
  try {
    created = await d.repos.analyses.createFromUpload({
      userId,
      paper: { title: inspection.title, doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
      file: {
        storageKey: key,
        originalName: sanitizeName(originalName),
        mimeType: "application/pdf",
        sizeBytes: bytes.byteLength,
        sha256: inspection.sha256,
        pageCount: inspection.pageCount,
      },
      mode: d.llmConnected ? "REAL" : "DEMO",
      modelProvider: d.llmInfo?.provider ?? null,
      modelName: d.llmInfo?.model ?? null,
      pipelineVersion: PIPELINE_VERSION,
      scoringVersion: SCORING_VERSION,
      steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
    });
  } catch (e) {
    await d.storage.delete(key).catch(() => undefined); // no dejar huérfanos
    throw e;
  }

  await d.jobs.enqueue(created.analysisId, { origin });
  return json<UploadResponse>({ analysisId: created.analysisId, mode: d.llmConnected ? "REAL" : "DEMO" }, { status: 202 });
}

export const sanitizeName = (name: string) => name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 200);

/** Reanuda un análisis fallido: el pipeline salta los pasos ya terminados. */
async function requeue(d: AppDeps, analysisId: string, origin?: string) {
  await d.repos.analyses.systemSetStatus(analysisId, "QUEUED", { errorMessage: null });
  await d.jobs.enqueue(analysisId, { origin });
}

/** POST /api/analyses/:id/retry */
export const retryHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const auth = await authenticate(req, d);
  if (!auth) return apiError(401, "Your session has expired. Please sign in again.", "unauthorized");
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  const limited = await d.limiters.upload.hit(`user:${auth.session.user.id}`);
  if (!limited.ok) return apiError(429, "Too many attempts. Try again later.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });
  const found = await d.repos.analyses.findStatus(id, auth.session.user.id);
  if (!found) return apiError(404, "Analysis not found.", "not_found");
  if (found.analysis.status !== "FAILED") return apiError(409, "Only a failed analysis can be retried.", "conflict");
  await requeue(d, id, new URL(req.url).origin);
  return withCookie(json({ ok: true }, { status: 202 }), auth.setCookie);
};

export const statusHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const auth = await authenticate(req, d);
  if (!auth) return apiError(401, "Your session has expired. Please sign in again.", "unauthorized");
  // 404 también para análisis de otros usuarios: no se revela su existencia.
  const found = await d.repos.analyses.findStatus(id, auth.session.user.id);
  if (!found) return apiError(404, "Analysis not found.", "not_found");
  const body: AnalysisStatusResponse = {
    id,
    mode: found.analysis.mode,
    status: found.analysis.status,
    steps: found.steps.map((s) => ({ key: s.key, status: s.status, message: s.message })),
    errorMessage: found.analysis.errorMessage,
  };
  return withCookie(json(body), auth.setCookie);
};
