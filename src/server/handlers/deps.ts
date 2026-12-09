import type { RateLimiter } from "@/server/auth/rate-limit";
import type { ServerEnv } from "@/server/config/env";
import type { PdfInspection } from "@/server/pdf/inspect";
import type { JobRunner } from "@/server/pipeline/jobRunner";
import type { Repositories } from "@/server/repositories/types";
import type { Literature } from "@/server/literature/service";
import type { StorageProvider } from "@/server/storage/types";

/** Todo lo que necesitan los handlers. Producción: src/server/container.ts. Pruebas: memoria. */
export interface AppDeps {
  repos: Repositories;
  storage: StorageProvider;
  jobs: JobRunner;
  /** Ejecuta el pipeline completo (lo usa la función de fondo de Netlify). */
  runPipeline?: (analysisId: string) => Promise<void>;
  /** Secreto de la función de fondo (JOB_SECRET o generado en Netlify Blobs). */
  jobSecret?: () => Promise<string>;
  env: ServerEnv;
  limiters: { login: RateLimiter; register: RateLimiter; upload: RateLimiter; lookup: RateLimiter };
  inspectPdf: (bytes: Uint8Array, opts: { maxPages: number }) => Promise<PdfInspection>;
  llmConnected: boolean;
  /** Modelo usado en análisis REAL, para trazabilidad. */
  llmInfo?: { provider: string; model: string };
  literature?: Literature;
  now?: () => Date;
  log?: (msg: string, err?: unknown) => void;
}

export const isSecure = (env: ServerEnv) => env.NODE_ENV === "production";
