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
import { chunkKey, chunkMetaKey, incomingStorageKey } from "@/server/storage/types";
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

    return withCookie(await ingestPdf(d, userId, bytes, parsed.data.fileName, new URL(req.url).origin), g.auth.setCookie);
  } finally {
    // ingestPdf guarda su propia copia con nombre definitivo; incoming/ siempre se limpia.
    await d.storage.delete(key).catch((e) => d.log?.(`could not delete ${key}`, e));
  }
};

// ── Subida por partes (Netlify Blobs) ────────────────────────────────────
//
//   1. POST /api/uploads/start   {fileName, size, contentType}
//      → {uploadId, chunkSize, parts}. Guarda un marcador con el tamaño.
//   2. PUT  /api/uploads/chunk?uploadId=…&index=i   (cuerpo binario ≤ 3 MB)
//   3. POST /api/uploads/complete {uploadId, fileName}  (mismo endpoint)
//
// Por qué 3 MB: las funciones de Netlify aceptan ~6 MB y un cuerpo binario
// viaja codificado en base64 (+33 %). Un PDF de 25 MB son 9 partes.

export const CHUNK_SIZE = 3 * 1024 * 1024;
const startBody = presignBody;
const ABANDONED_MS = 24 * 60 * 60 * 1000;

type ChunkMeta = { size: number; parts: number; createdAt: number };

async function guardChunked(req: Request, d: AppDeps) {
  const auth = await authenticate(req, d);
  if (!auth) return { error: apiError(401, "Your session has expired. Please sign in again.", "unauthorized") };
  if (!isSameOrigin(req, d.env.APP_URL)) return { error: apiError(403, "Invalid request origin.", "forbidden") };
  if (d.env.UPLOAD_MODE !== "chunked") return { error: apiError(404, "Chunked uploads are not enabled on this server.", "not_found") };
  return { auth };
}

async function readMeta(d: AppDeps, userId: string, uploadId: string): Promise<ChunkMeta | null> {
  if ((await d.storage.size(chunkMetaKey(userId, uploadId))) === null) return null;
  return JSON.parse(new TextDecoder().decode(await d.storage.get(chunkMetaKey(userId, uploadId)))) as ChunkMeta;
}

async function deletePrefix(d: AppDeps, userId: string, uploadId: string, parts: number) {
  const keys = [chunkMetaKey(userId, uploadId), ...Array.from({ length: parts }, (_, i) => chunkKey(userId, uploadId, i))];
  await Promise.all(keys.map((k) => d.storage.delete(k).catch(() => undefined)));
}

export const startChunkedHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guardChunked(req, d);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const limited = await d.limiters.upload.hit(`user:${userId}`);
  if (!limited.ok) return apiError(429, "Upload limit reached. Try again later.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });

  const parsed = startBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid upload request.", "validation");
  const { fileName, size, contentType } = parsed.data;
  const meta = checkPdfMeta({ name: fileName, size, type: contentType }, d.env.MAX_PDF_SIZE_MB);
  if (!meta.ok) return apiError(meta.code === "size" ? 413 : 400, meta.message, meta.code === "size" ? "too_large" : "invalid_pdf");

  // Limpieza de subidas propias abandonadas (no hay reglas de ciclo de vida en Blobs).
  if (d.storage.list) {
    const now = Date.now();
    const keys = await d.storage.list(`incoming/${userId}/`).catch(() => [] as string[]);
    for (const k of keys.filter((k) => k.endsWith("/meta"))) {
      const id = k.split("/")[2]!;
      const m = await readMeta(d, userId, id).catch(() => null);
      if (m && now - m.createdAt > ABANDONED_MS) await deletePrefix(d, userId, id, m.parts);
    }
  }

  const uploadId = randomUUID();
  const parts = Math.ceil(size / CHUNK_SIZE);
  const m: ChunkMeta = { size, parts, createdAt: Date.now() };
  await d.storage.put(chunkMetaKey(userId, uploadId), new TextEncoder().encode(JSON.stringify(m)), "application/json");
  return withCookie(json({ uploadId, chunkSize: CHUNK_SIZE, parts }), g.auth.setCookie);
};

export const chunkHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guardChunked(req, d);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const url = new URL(req.url);
  const uploadId = url.searchParams.get("uploadId") ?? "";
  const index = Number(url.searchParams.get("index"));
  if (!UUID.test(uploadId) || !Number.isInteger(index) || index < 0) return apiError(400, "Invalid upload request.", "validation");

  // Solo se aceptan partes de una subida iniciada por este usuario (marcador).
  const m = await readMeta(d, userId, uploadId);
  if (!m) return apiError(404, "The upload was not found or has expired. Please upload the file again.", "not_found");
  if (index >= m.parts) return apiError(400, "Invalid upload request.", "validation");

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > CHUNK_SIZE) return apiError(413, "Upload part too large.", "too_large");
  const bytes = new Uint8Array(await req.arrayBuffer());
  const expected = index < m.parts - 1 ? CHUNK_SIZE : m.size - CHUNK_SIZE * (m.parts - 1);
  if (bytes.byteLength !== expected) return apiError(400, "Upload part has an unexpected size.", "validation");

  const key = chunkKey(userId, uploadId, index);
  await d.storage.delete(key).catch(() => undefined); // reintento de la misma parte
  await d.storage.put(key, bytes, "application/octet-stream");
  return withCookie(json({ ok: true }), g.auth.setCookie);
};

/** Reúne las partes y aplica exactamente las mismas comprobaciones que las otras vías. */
export const completeChunkedHandler = (d: AppDeps) => async (req: Request) => {
  const g = await guardChunked(req, d);
  if (g.error) return g.error;
  const userId = g.auth.session.user.id;
  const parsed = completeBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid upload request.", "validation");
  const { uploadId, fileName } = parsed.data;
  const m = await readMeta(d, userId, uploadId);
  if (!m) return apiError(404, "The upload was not found or has expired. Please upload the file again.", "not_found");

  try {
    const maxBytes = d.env.MAX_PDF_SIZE_MB * 1024 * 1024;
    if (m.size > maxBytes) return apiError(413, `The file is larger than ${d.env.MAX_PDF_SIZE_MB} MB.`, "too_large");
    const bytes = new Uint8Array(m.size);
    let offset = 0;
    for (let i = 0; i < m.parts; i++) {
      const key = chunkKey(userId, uploadId, i);
      const sz = await d.storage.size(key);
      if (sz === null) return apiError(400, "The upload is incomplete. Please try again.", "validation");
      if (offset + sz > m.size) return apiError(400, "Upload part has an unexpected size.", "validation");
      bytes.set(await d.storage.get(key), offset);
      offset += sz;
    }
    if (offset !== m.size) return apiError(400, "The upload is incomplete. Please try again.", "validation");
    const sig = checkPdfSignature(bytes.subarray(0, 1024));
    if (!sig.ok) return apiError(400, sig.message, "invalid_pdf");
    return withCookie(await ingestPdf(d, userId, bytes, fileName, new URL(req.url).origin), g.auth.setCookie);
  } finally {
    await deletePrefix(d, userId, uploadId, m.parts);
  }
};
