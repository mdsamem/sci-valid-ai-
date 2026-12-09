// Subida directa al bucket (R2/S3) para despliegues serverless.
//
//   1. POST /api/uploads/presign   {fileName, size, contentType}
//      → URL firmada (10 min) a incoming/{userId}/{uploadId}.pdf
//   2. El navegador hace PUT del PDF directamente al bucket.
//   3. POST /api/uploads/complete  {uploadId, fileName}
//      → el servidor descarga el objeto, aplica las MISMAS comprobaciones que
//        la subida multipart (tamaño, firma %PDF, inspección pdf.js) y crea
//        el análisis. La zona incoming/ se borra siempre al terminar.
//
// El userId forma parte de la clave: un usuario no puede completar la subida
// de otro, y no hace falta guardar estado entre los pasos 1 y 3.

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiError, isSameOrigin, json } from "@/server/http";
import { incomingStorageKey } from "@/server/storage/types";
import { checkPdfMeta, checkPdfSignature } from "@/lib/validation/upload";
import type { PresignResponse } from "@/types/api";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";
import { ingestPdf } from "./analyses";

const PRESIGN_TTL_SEC = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const presignBody = z.object({
  fileName: z.string().min(1).max(300),
  size: z.number().int().positive(),
  contentType: z.string().max(100),
});
const completeBody = z.object({ uploadId: z.string().regex(UUID), fileName: z.string().min(1).max(300) });

const withCookie = (res: Response, setCookie?: string) => {
  if (setCookie) res.headers.append("Set-Cookie", setCookie);
  return res;
};

async function guard(req: Request, d: AppDeps) {
  const auth = await authenticate(req, d);
  if (!auth) return { error: apiError(401, "Your session has expired. Please sign in again.", "unauthorized") };
  if (!isSameOrigin(req, d.env.APP_URL)) return { error: apiError(403, "Invalid request origin.", "forbidden") };
  if (d.env.UPLOAD_MODE !== "direct" || !d.storage.presignPut) {
    return { error: apiError(404, "Direct uploads are not enabled on this server.", "not_found") };
  }
  return { auth };
}

export const presignHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guard(req, d);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;

  // El límite de subidas se cuenta aquí, una vez por archivo.
  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Upload limit reached. Try again later.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });

  const parsed = presignBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid upload request.", "validation");
  const { fileName, size, contentType } = parsed.data;
  const meta = checkPdfMeta({ name: fileName, size, type: contentType }, d.env.MAX_PDF_SIZE_MB);
  if (!meta.ok) return apiError(meta.code === "size" ? 413 : 400, meta.message, meta.code === "size" ? "too_large" : "invalid_pdf");

  const uploadId = randomUUID();
  const headers = { "Content-Type": "application/pdf" };
  const url = await d.storage.presignPut!(incomingStorageKey(userId, uploadId), { contentType: headers["Content-Type"], contentLength: size, expiresInSeconds: PRESIGN_TTL_SEC });
  return withCookie(json<PresignResponse>({ uploadId, url, headers, expiresInSeconds: PRESIGN_TTL_SEC }), g.auth.setCookie);
};

export const completeHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guard(req, d);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;

  const parsed = completeBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid upload request.", "validation");
  const key = incomingStorageKey(userId, parsed.data.uploadId);
  const maxBytes = d.env.MAX_PDF_SIZE_MB * 1024 * 1024;

  try {
    // Se mira el tamaño antes de descargar: nunca se lee a memoria un objeto excesivo.
    const size = await d.storage.size(key);
    if (size === null) return apiError(404, "The upload was not found or has expired. Please upload the file again.", "not_found");
    if (size > maxBytes) return apiError(413, `The file is larger than ${d.env.MAX_PDF_SIZE_MB} MB.`, "too_large");
    if (size === 0) return apiError(400, "The file is empty.", "invalid_pdf");

    const bytes = await d.storage.get(key);
    if (bytes.byteLength > maxBytes) return apiError(413, `The file is larger than ${d.env.MAX_PDF_SIZE_MB} MB.`, "too_large");
    const sig = checkPdfSignature(bytes.subarray(0, 1024));
    if (!sig.ok) return apiError(400, sig.message, "invalid_pdf");

    return withCookie(await ingestPdf(d, userId, bytes, parsed.data.fileName), g.auth.setCookie);
  } finally {
    // ingestPdf guarda su propia copia con nombre definitivo; incoming/ siempre se limpia.
    await d.storage.delete(key).catch((e) => d.log?.(`could not delete ${key}`, e));
  }
};
