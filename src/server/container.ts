import "server-only";
import { createMemoryRateLimitStore, createStoreRateLimiter, type RateLimitStore } from "@/server/auth/rate-limit";
import { getEnv, jobFunctionUrl, llmIsReal } from "@/server/config/env";
import { prisma } from "@/server/db/client";
import type { AppDeps } from "@/server/handlers/deps";
import { extractPdfText } from "@/server/pdf/extract";
import { inspectPdf } from "@/server/pdf/inspect";
import { createOpenAIProvider } from "@/server/ai/providers/openai";
import { createAnthropicProvider } from "@/server/ai/providers/anthropic";
import { createLiterature } from "@/server/literature/service";
import type { LLMProvider } from "@/server/ai/types";
import { createInlineJobRunner, createNetlifyJobRunner } from "@/server/pipeline/jobRunner";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createPrismaRepositories } from "@/server/repositories/prisma";
import { createLocalStorage } from "@/server/storage/local";
import { createS3Storage } from "@/server/storage/s3";
import { createBlobsStorage } from "@/server/storage/blobs";
import { runThesis, THESIS_JOB_PREFIX } from "@/server/thesis/run";
import { DRAFT_JOB_PREFIX, runDraft } from "@/server/thesis/draft";
import type { StorageProvider } from "@/server/storage/types";

// Composición de dependencias de producción. Un único lugar para cambiar
// la base de datos, el almacenamiento o la cola de trabajos.

const MIN = 60 * 1000;
/** Recomendado por OpenAI para trabajo diario (dic. 2026). Cambiable con LLM_MODEL. */
export const DEFAULT_OPENAI_MODEL = "gpt-6.2-sol";
/** Recomendado por Anthropic como el mejor equilibrio entre calidad y costo. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
let deps: AppDeps | undefined;

export function getDeps(): AppDeps {
  if (deps) return deps;
  const env = getEnv();
  const repos = createPrismaRepositories(prisma);
  const storage: StorageProvider =
    env.STORAGE_DRIVER === "blobs"
      ? createBlobsStorage()
      : env.STORAGE_DRIVER === "s3"
      ? createS3Storage({
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          bucket: env.S3_BUCKET!,
          accessKeyId: env.S3_ACCESS_KEY_ID!,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
        })
      : createLocalStorage(env.STORAGE_LOCAL_DIR);
  const llmConnected = llmIsReal(env);
  let llm: LLMProvider | undefined;
  if (llmConnected && env.LLM_PROVIDER === "anthropic") {
    llm = createAnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY!, model: env.LLM_MODEL ?? DEFAULT_ANTHROPIC_MODEL });
  } else if (llmConnected && env.LLM_PROVIDER === "openai") {
    llm = createOpenAIProvider({ apiKey: env.OPENAI_API_KEY!, model: env.LLM_MODEL ?? DEFAULT_OPENAI_MODEL });
  }

  const log = (msg: string, err?: unknown) => console.error(`[sci-valid] ${msg}`, err ?? "");
  const literature =
    env.LITERATURE_ENABLED === "true"
      ? createLiterature({ contactEmail: env.CONTACT_EMAIL, ncbiApiKey: env.NCBI_API_KEY, ncbiTool: env.NCBI_TOOL, cache: repos.literatureCache })
      : undefined;
  // Una sola cola para tres tipos de trabajo: análisis de artículos, temas de tesis ("thesis:<id>")
  // y borradores de sección del redactor de tesis ("draft:<id>").
  const runPipeline = (id: string) =>
    id.startsWith(THESIS_JOB_PREFIX)
      ? runThesis(id.slice(THESIS_JOB_PREFIX.length), { theses: repos.theses, llm, literature, log })
      : id.startsWith(DRAFT_JOB_PREFIX)
        ? runDraft(id.slice(DRAFT_JOB_PREFIX.length), { drafts: repos.thesisDrafts, projects: repos.thesisProjects, llm, log })
        : runAnalysis(id, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected, llm, literature, log });
  const rateStore: RateLimitStore = env.RATE_LIMIT_STORE === "db" ? repos.rateLimits : createMemoryRateLimitStore();
  const limiter = (name: string, limit: number, windowMs: number) => createStoreRateLimiter(rateStore, name, limit, windowMs);
  let secretPromise: Promise<string> | undefined;
  const jobSecret = () =>
    env.JOB_SECRET
      ? Promise.resolve(env.JOB_SECRET)
      : (secretPromise ??= (storage.secret ? storage.secret("job-hmac") : Promise.reject(new Error("JOB_SECRET is not configured"))).catch((e) => {
          secretPromise = undefined; // reintentar en la siguiente petición
          throw e;
        }));
  deps = {
    env,
    runPipeline,
    jobSecret,
    repos,
    storage,
    llmConnected,
    llmInfo: llm && { provider: llm.id, model: llm.model },
    literature,
    inspectPdf,
    log,
    jobs:
      env.JOB_RUNNER === "netlify"
        ? createNetlifyJobRunner({ functionUrl: (origin) => jobFunctionUrl(env, origin), secret: jobSecret, log })
        : createInlineJobRunner(runPipeline, log),
    limiters: {
      login: limiter("login", 5, 15 * MIN),
      register: limiter("register", 5, 60 * MIN),
      upload: limiter("upload", 20, 60 * MIN),
      lookup: limiter("lookup", 60, 60 * MIN),
    },
  };
  return deps;
}
