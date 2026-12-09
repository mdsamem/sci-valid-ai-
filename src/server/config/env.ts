import { z } from "zod";

// Variables de entorno del servidor, validadas una vez. Si falta algo
// obligatorio, la app falla al arrancar con un mensaje claro en lugar de
// fallar a mitad de una petición.

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url().optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./.storage"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  // Subida: "multipart" pasa el PDF por el servidor (servidor Node propio).
  // "direct" sube del navegador al bucket con URL firmada (Netlify: las
  // funciones aceptan cuerpos de ~6 MB como máximo). Requiere STORAGE_DRIVER=s3.
  UPLOAD_MODE: z.enum(["multipart", "direct"]).default("multipart"),

  // Ejecución del pipeline: "inline" (mismo proceso) o "netlify" (Background Function).
  JOB_RUNNER: z.enum(["inline", "netlify"]).default("inline"),
  /** Secreto HMAC para invocar la función de fondo. Mínimo 32 caracteres. */
  JOB_SECRET: z.string().min(32).optional(),
  /** Por defecto: APP_URL + /.netlify/functions/run-analysis-background */
  JOB_FUNCTION_URL: z.string().url().optional(),

  // Rate limit: "memory" (una instancia) o "db" (tabla compartida; serverless).
  RATE_LIMIT_STORE: z.enum(["memory", "db"]).default("memory"),

  MAX_PDF_SIZE_MB: z.coerce.number().int().min(1).max(100).default(25),
  MAX_PDF_PAGES: z.coerce.number().int().min(1).max(1000).default(80),

  LLM_PROVIDER: z.enum(["mock", "anthropic", "openai"]).default("mock"),
  LLM_MODEL: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),

  // Literatura científica (Fase 8). Sin claves obligatorias.
  LITERATURE_ENABLED: z.enum(["true", "false"]).default("true"),
  CONTACT_EMAIL: z.string().email().optional(),
  NCBI_API_KEY: z.string().optional(),
  NCBI_TOOL: z.string().regex(/^\S+$/).default("sci-valid-ai"),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function getEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  if (cached && source === process.env) return cached;
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v])));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  const env = parsed.data;
  if (env.STORAGE_DRIVER === "s3" && !(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY)) {
    throw new Error("STORAGE_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
  }
  if (env.UPLOAD_MODE === "direct" && env.STORAGE_DRIVER !== "s3") {
    throw new Error("UPLOAD_MODE=direct requires STORAGE_DRIVER=s3 (Cloudflare R2 or S3).");
  }
  if (env.JOB_RUNNER === "netlify" && !env.JOB_SECRET) {
    throw new Error("JOB_RUNNER=netlify requires JOB_SECRET (at least 32 random characters).");
  }
  if (source === process.env) cached = env;
  return env;
}

/** Hay un modelo real conectado ⇒ los análisis nuevos son REAL; si no, DEMO. */
export function llmIsReal(env: ServerEnv): boolean {
  if (env.LLM_PROVIDER === "anthropic") return !!env.ANTHROPIC_API_KEY;
  if (env.LLM_PROVIDER === "openai") return !!env.OPENAI_API_KEY;
  return false;
}

export const jobFunctionUrl = (env: ServerEnv) =>
  env.JOB_FUNCTION_URL ?? `${env.APP_URL.replace(/\/$/, "")}/.netlify/functions/run-analysis-background`;
