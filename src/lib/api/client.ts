// Cliente HTTP del navegador. Toda llamada al backend pasa por aquí.
import type { ApiErrorBody, AnalysisStatusResponse, LookupResponse, OkResponse, PresignResponse, RegisterResponse, UploadResponse } from "@/types/api";
import type { RegisterInput } from "@/lib/validation/auth";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ApiErrorBody["code"],
  ) {
    super(message);
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(body?.error ?? `Request failed (${res.status}).`, res.status, body?.code);
}

async function json<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, { ...init, headers: { Accept: "application/json", ...init?.headers } });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0);
  }
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

/** Subida con progreso real (fetch no expone progreso de subida). */
export function uploadPaper(file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/papers/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      const body = xhr.response as (UploadResponse & ApiErrorBody) | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.analysisId) resolve(body);
      else reject(new ApiError(body?.error ?? `Upload failed (${xhr.status}).`, xhr.status, body?.code));
    };
    xhr.onerror = () => reject(new ApiError("Network error during upload.", 0));
    xhr.onabort = () => reject(new ApiError("Upload cancelled.", 0));
    signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export type UploadMode = "multipart" | "direct" | "chunked";

/**
 * Subida directa al bucket (despliegue serverless): pide una URL firmada,
 * hace PUT del archivo al almacenamiento y pide al servidor que lo valide.
 * La barra llega al 95 % con el PUT; el último tramo es la validación.
 */
export async function uploadPaperDirect(file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<UploadResponse> {
  const presign = await json<PresignResponse>("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, size: file.size, contentType: file.type || "application/pdf" }),
    signal,
  });
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presign.url);
    for (const [k, v] of Object.entries(presign.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 95));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(`The storage service rejected the upload (${xhr.status}).`, xhr.status)));
    // Un fallo aquí suele ser CORS mal configurado en el bucket (ver docs/DEPLOY-NETLIFY.md).
    xhr.onerror = () => reject(new ApiError("Network error during upload.", 0));
    xhr.onabort = () => reject(new ApiError("Upload cancelled.", 0));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
  const res = await json<UploadResponse>("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId: presign.uploadId, fileName: file.name }),
    signal,
  });
  onProgress(100);
  return res;
}

/**
 * Subida por partes (Netlify Blobs): el servidor indica el tamaño de parte;
 * cada parte se reintenta hasta 3 veces. La barra llega al 95 % con la
 * última parte; el último tramo es la validación del PDF.
 */
export async function uploadPaperChunked(file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<UploadResponse> {
  const start = await json<{ uploadId: string; chunkSize: number; parts: number }>("/api/uploads/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, size: file.size, contentType: file.type || "application/pdf" }),
    signal,
  });
  for (let i = 0; i < start.parts; i++) {
    const part = file.slice(i * start.chunkSize, Math.min(file.size, (i + 1) * start.chunkSize));
    for (let attempt = 1; ; attempt++) {
      try {
        await json<{ ok: true }>(`/api/uploads/chunk?uploadId=${encodeURIComponent(start.uploadId)}&index=${i}`, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: part,
          signal,
        });
        break;
      } catch (e) {
        // Errores 4xx no se reintentan (sesión caducada, tamaño inválido…).
        if (attempt >= 3 || signal?.aborted || (e instanceof ApiError && e.status >= 400 && e.status < 500)) throw e;
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
    onProgress(Math.round(((i + 1) / start.parts) * 95));
  }
  const res = await json<UploadResponse>("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId: start.uploadId, fileName: file.name }),
    signal,
  });
  onProgress(100);
  return res;
}

/** Reanuda un análisis fallido (los pasos terminados no se repiten). */
export const retryAnalysis = (id: string) =>
  json<{ ok: true }>(`/api/analyses/${encodeURIComponent(id)}/retry`, { method: "POST" });

export const getAnalysisStatus = (id: string, signal?: AbortSignal) =>
  json<AnalysisStatusResponse>(`/api/analyses/${encodeURIComponent(id)}/status`, { signal, cache: "no-store" });

export const registerAccount = (input: RegisterInput) =>
  json<RegisterResponse>("/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: input.name, email: input.email, institution: input.institution, password: input.password }),
  });

export const loginWithPassword = (input: { email: string; password: string }) =>
  json<OkResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

export const logout = () => json<OkResponse>("/api/auth/logout", { method: "POST" });

export const lookupPaper = (id: { doi: string } | { pmid: string }) =>
  json<LookupResponse>("/api/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id) });
