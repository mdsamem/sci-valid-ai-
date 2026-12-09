// Contratos HTTP entre frontend y backend. Fase 4 implementa los handlers.
import type { AnalysisMode, AnalysisStatus, StepKey, StepStatus } from "./analysis";

export interface ApiErrorBody {
  error: string;
  /** "not_implemented" mientras el backend de la fase correspondiente no exista. */
  code?: "not_implemented" | "validation" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "too_large" | "rate_limited" | "invalid_pdf" | "internal";
}

/** POST /api/papers/upload (multipart, campo "file") → 202 */
export interface UploadResponse {
  analysisId: string;
  mode: AnalysisMode;
  /** true si este usuario ya había subido el mismo archivo: se devuelve su análisis. */
  duplicate?: boolean;
}

/** GET /api/analyses/:id/status */
export interface AnalysisStatusResponse {
  id: string;
  mode: AnalysisMode;
  status: AnalysisStatus;
  steps: { key: StepKey; status: StepStatus; message?: string | null }[];
  errorMessage?: string | null;
}

/** POST /api/register, POST /api/auth/login, POST /api/auth/logout */
export interface OkResponse {
  ok: true;
}
export type RegisterResponse = OkResponse;

/** POST /api/lookup  { doi } | { pmid } */
export interface LookupResponse {
  title: string;
  authors: string[];
  journal: string | null;
  year: number | null;
  doi: string | null;
  pmid: string | null;
  url: string;
  abstract: string | null;
  /** PDF de acceso abierto informado por Europe PMC, si existe. */
  openAccessPdfUrl: string | null;
  sources: string[];
}

/** POST /api/uploads/presign → el navegador hace PUT a `url` con estas cabeceras exactas. */
export interface PresignResponse {
  uploadId: string;
  url: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
}
