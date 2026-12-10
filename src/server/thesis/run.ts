// Ejecución completa de una evaluación de tema de tesis (en segundo plano).
import { LLMError, type LLMProvider } from "@/server/ai/types";
import type { Literature } from "@/server/literature/service";
import { technicalReason } from "@/server/pipeline/runAnalysis";
import type { ThesisRepository } from "@/server/repositories/types";
import type { ThesisLiterature } from "@/types/thesis";
import { assembleResult, evaluateThesis, planThesis } from "./evaluate";
import { searchThesisLiterature } from "./literature";
import { scoreThesis } from "./scoring";

export interface ThesisRunDeps {
  theses: ThesisRepository;
  llm?: LLMProvider;
  literature?: Literature;
  now?: () => Date;
  log?: (msg: string, err?: unknown) => void;
}

/** Prefijo de los trabajos de tesis en la cola compartida con los análisis. */
export const THESIS_JOB_PREFIX = "thesis:";

export async function runThesis(id: string, deps: ThesisRunDeps): Promise<void> {
  const now = deps.now ?? (() => new Date());
  const rec = await deps.theses.systemGet(id);
  if (!rec || rec.status === "COMPLETED") return;
  await deps.theses.systemSetStatus(id, "PROCESSING", { errorMessage: null });

  if (!deps.llm) {
    await deps.theses.systemSetStatus(id, "FAILED", {
      errorMessage: "No hay un modelo de IA conectado. Configura ANTHROPIC_API_KEY en el servidor y pulsa Reintentar.",
    });
    return;
  }

  try {
    const plan = await planThesis({ llm: deps.llm }, rec);
    const lit: ThesisLiterature = deps.literature
      ? await searchThesisLiterature(deps.literature, plan.searchConcepts, now())
      : { query: "", total: null, lastFiveYears: null, systematicReviews: null, references: [], errors: ["Búsqueda de literatura desactivada"] };
    const ev = await evaluateThesis({ llm: deps.llm }, rec, plan, lit);
    const scoring = scoreThesis(ev);
    const result = assembleResult(plan, ev, lit, scoring, now());
    await deps.theses.systemSaveResult(id, { result, overallScore: scoring.overall, verdict: scoring.verdict });
    await deps.theses.systemSetStatus(id, "COMPLETED", { completedAt: now(), errorMessage: null });
  } catch (err) {
    deps.log?.(`thesis ${id} failed`, err);
    const reason =
      err instanceof LLMError && err.kind === "auth"
        ? "El proveedor de IA rechazó la clave. Revisa ANTHROPIC_API_KEY y pulsa Reintentar."
        : `La evaluación no pudo completarse (${err instanceof LLMError ? err.message : technicalReason(err)}). Puedes pulsar Reintentar.`;
    await deps.theses.systemSetStatus(id, "FAILED", { errorMessage: reason });
  }
}
