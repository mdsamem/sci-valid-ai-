// Orquestador del análisis. Cada paso tiene un handler; los que aún no
// existen se marcan SKIPPED con el motivo, nunca DONE con datos inventados.
// Es reanudable: los pasos ya DONE/SKIPPED no se repiten.

import type { ExtractedPaper } from "@/server/ai/services/contracts";
import { LLMError, type LLMProvider } from "@/server/ai/types";
import { createAiHandlers } from "./ai-steps";
import { enrichMetadata, findRelatedEvidence, toReference, type Literature } from "@/server/literature/service";
import { classifyStudyDesign } from "@/server/extraction/design";
import { extractPaper } from "@/server/extraction/paper";
import type { PdfText } from "@/server/pdf/extract";
import { computeScore, SCORING_VERSION } from "@/server/scoring/scoring";
import type { AnalysisRepository, AnalysisRecord, PaperWithFile } from "@/server/repositories/types";
import type { StorageProvider } from "@/server/storage/types";
import { getSpecialty } from "@/specialties/registry";
import { ANALYSIS_STEPS, type DataProvenance, type StepKey } from "@/types/analysis";
import { EXTRACTION_VERSION, type ExtractionSummary, type FieldSource } from "@/types/extraction";
import { designLabel } from "@/lib/format";

export const PIPELINE_VERSION = "0.8.0";
export { SCORING_VERSION };

export interface StepContext {
  analysis: AnalysisRecord;
  paper: PaperWithFile;
  llmConnected: boolean;
  /** Artículo extraído, compartido entre pasos de una misma ejecución. */
  extracted: () => Promise<ExtractedPaper>;
}

export type StepOutcome = { status: "DONE" | "SKIPPED"; message?: string };
export type StepHandler = (ctx: StepContext, deps: PipelineDeps) => Promise<StepOutcome>;

export interface PipelineDeps {
  analyses: AnalysisRepository;
  storage: StorageProvider;
  extractText: (bytes: Uint8Array) => Promise<PdfText>;
  llmConnected: boolean;
  /** Con proveedor: los pasos 3–7 usan IA. Sin él: se marcan SKIPPED. */
  llm?: LLMProvider;
  /** Conectores de literatura (Crossref, PubMed, Europe PMC, ClinicalTrials.gov). */
  literature?: Literature;
  handlers?: Partial<Record<StepKey, StepHandler>>;
  now?: () => Date;
  log?: (msg: string, err?: unknown) => void;
}

const NO_MODEL = "Skipped: no AI model connected.";

/** Handlers por defecto de la Fase 4. Fases 6–8 los sustituyen. */
function summarize(p: ExtractedPaper): ExtractionSummary {
  const src = (f: { provenance: DataProvenance; evidence?: { page?: number; quote?: string } }, present: boolean): FieldSource | undefined =>
    present ? { provenance: f.provenance, page: f.evidence?.page, quote: f.evidence?.quote } : undefined;
  return {
    version: EXTRACTION_VERSION,
    pageCount: p.pageCount,
    wordCount: p.bodyText.split(/\s+/).filter(Boolean).length,
    abstractFound: !!p.abstract.value,
    referencesFound: p.referencesText.length > 0,
    sections: p.sections.map((x) => ({ heading: x.heading, kind: x.kind, page: x.pageStart })),
    fields: {
      title: src(p.title, !!p.title.value),
      journal: undefined,
      authors: src(p.authors, p.authors.value.length > 0),
      year: src(p.year, p.year.value != null),
      doi: src(p.doi, !!p.doi.value),
      pmid: src(p.pmid, !!p.pmid.value),
      abstract: src(p.abstract, !!p.abstract.value),
    },
  };
}

export const DEFAULT_HANDLERS: Record<StepKey, StepHandler> = {
  READING_PAPER: async (ctx, deps) => {
    const p = await ctx.extracted();
    const summary = summarize(p);
    const meta = {
      // Si no se encuentra un título en la maqueta se conserva el de las propiedades del PDF.
      title: p.title.value ?? ctx.paper.title,
      authors: p.authors.value,
      year: p.year.value,
      doi: p.doi.value,
      pmid: p.pmid.value,
      abstract: p.abstract.value,
      journal: null as string | null,
    };
    let note = "";
    if (deps.literature && (meta.doi || meta.pmid)) {
      // Metadatos autoritativos por DOI/PMID: sustituyen a los heurísticos y lo indican.
      try {
        const ext = await enrichMetadata(deps.literature, { doi: meta.doi, pmid: meta.pmid });
        if (ext) {
          const from: FieldSource = { provenance: "EXTERNAL_API", quote: ext.sources.join(" + ") };
          if (ext.title) (meta.title = ext.title), (summary.fields.title = from);
          if (ext.authors) (meta.authors = ext.authors), (summary.fields.authors = from);
          if (ext.journal) (meta.journal = ext.journal), (summary.fields.journal = from);
          if (ext.year) (meta.year = ext.year), (summary.fields.year = from);
          if (ext.doi && !meta.doi) (meta.doi = ext.doi), (summary.fields.doi = from);
          if (ext.pmid && !meta.pmid) (meta.pmid = ext.pmid), (summary.fields.pmid = from);
          summary.verifiedBy = ext.sources;
          note = ` Metadata confirmed with ${ext.sources.join(" and ")}.`;
        } else note = " The identifier was not found in Crossref/PubMed.";
      } catch {
        note = " Metadata lookup unavailable right now; extracted values kept.";
      }
    }
    await deps.analyses.systemSaveExtraction(ctx.analysis.id, { paper: meta, extractedText: p.fullText, summary });
    const parts = [`${p.pageCount} page(s)`, `${p.sections.length} section(s)`, p.abstract.value ? "abstract found" : "no abstract found"];
    return { status: "DONE", message: `Text extracted: ${parts.join(", ")}.${note}` };
  },
  IDENTIFYING_DESIGN: async (ctx, deps) => {
    const result = classifyStudyDesign(await ctx.extracted());
    const specialty = result.specialtySlug ? getSpecialty(result.specialtySlug) : undefined;
    await deps.analyses.systemSaveClassification(ctx.analysis.id, {
      classification: {
        version: EXTRACTION_VERSION,
        design: result.design.value,
        confidence: result.confidence,
        provenance: result.design.provenance,
        alternative: result.alternative,
        reportingGuidelines: result.reportingGuidelines,
        evidence: result.evidence,
        specialtySlug: result.specialtySlug,
        specialtyTerms: result.specialtyTerms,
      },
      specialtyName: specialty?.name ?? null,
    });
    const design = result.design.value === "UNKNOWN" ? "Study design could not be identified" : `${designLabel(result.design.value)} (${result.confidence.toLowerCase().replace("_", " ")} confidence)`;
    return { status: "DONE", message: `${design}${specialty ? ` · ${specialty.name}` : ""}.` };
  },
  EXTRACTING_METHODOLOGY: async () => ({ status: "SKIPPED", message: NO_MODEL }),
  EVALUATING_STATISTICS: async () => ({ status: "SKIPPED", message: NO_MODEL }),
  DETECTING_BIAS: async () => ({ status: "SKIPPED", message: NO_MODEL }),
  EVALUATING_CONCLUSIONS: async () => ({ status: "SKIPPED", message: NO_MODEL }),
  ASSESSING_RELEVANCE: async (ctx, deps) => {
    // Sin IA: se buscan y guardan los registros relacionados, sin juzgar la consistencia.
    if (!deps.literature) return { status: "SKIPPED", message: "Skipped: literature search is disabled." };
    const related = await findRelatedEvidence(deps.literature, await ctx.extracted());
    const current = await deps.analyses.systemGetEvaluation(ctx.analysis.id);
    await deps.analyses.systemSaveEvaluation(ctx.analysis.id, {
      ...current,
      references: [...related.registrations.map((r) => toReference(r, "REGISTRATION")), ...related.records.map((r) => toReference(r, "RELATED"))],
    });
    const failed = related.errors.length ? ` Unavailable: ${related.errors.join(", ")}.` : "";
    return { status: "DONE", message: `${related.records.length} related record(s) found; consistency not assessed (no AI model).${failed}` };
  },
  GENERATING_REPORT: async (ctx, deps) => {
    // Combina lo evaluado (determinista). Sin dimensiones evaluadas, la puntuación queda en null.
    const evaluation = await deps.analyses.systemGetEvaluation(ctx.analysis.id);
    const criticalConcerns = evaluation.findings.filter((f) => f.type === "CRITICAL_CONCERN").length;
    const res = computeScore({ design: ctx.paper.studyType, dimensions: ctx.analysis.scores, criticalConcerns });
    await deps.analyses.systemSaveScores(ctx.analysis.id, {
      scores: ctx.analysis.scores,
      overallScore: res.overallScore,
      evidenceLevel: res.evidenceLevel,
    });
    // El nivel de confianza lo fija la escala, no el modelo.
    if (evaluation.trust.mainStrength || evaluation.trust.conclusionsNote) {
      await deps.analyses.systemSaveEvaluation(ctx.analysis.id, { ...evaluation, trust: { ...evaluation.trust, level: res.trustLevel } });
    }
    if (res.overallScore == null) return { status: "DONE", message: "Not enough assessed dimensions to compute an overall score." };
    return { status: "DONE", message: `Overall ${res.overallScore}/100 · ${res.evidenceLevel}${criticalConcerns ? ` · ${criticalConcerns} critical concern(s)` : ""}.` };
  },
};

/** Primera línea del error, sin credenciales, acotada. */
export function technicalReason(err: unknown): string {
  const raw = err instanceof Error ? `${err.name !== "Error" ? `${err.name}: ` : ""}${err.message}` : String(err);
  return (
    raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(" ")
      .replace(/postgres(ql)?:\/\/\S+/gi, "postgres://***")
      .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-***")
      .slice(0, 300) || "unknown error"
  );
}

export async function runAnalysis(analysisId: string, deps: PipelineDeps): Promise<void> {
  const now = deps.now ?? (() => new Date());
  const handlers = { ...DEFAULT_HANDLERS, ...(deps.llm ? createAiHandlers(deps.llm) : {}), ...deps.handlers };
  const loaded = await deps.analyses.systemGet(analysisId);
  if (!loaded) return;

  // Se extrae una sola vez por ejecución; al reanudar, se vuelve a leer del almacenamiento.
  let extraction: Promise<ExtractedPaper> | undefined;
  const extracted = () =>
    (extraction ??= (async () => {
      const key = loaded.paper.file?.storageKey;
      if (!key) throw new Error("Paper file missing");
      return extractPaper(await deps.extractText(await deps.storage.get(key)));
    })());
  if (loaded.analysis.status === "COMPLETED" || loaded.analysis.status === "CANCELLED") return;

  await deps.analyses.systemSetStatus(analysisId, "PROCESSING", { startedAt: now(), errorMessage: null });

  for (const { key } of ANALYSIS_STEPS) {
    const current = loaded.steps.find((s) => s.key === key);
    if (current?.status === "DONE" || current?.status === "SKIPPED") continue;

    await deps.analyses.systemSetStep(analysisId, key, { status: "RUNNING", startedAt: now(), message: null });
    try {
      // Se recarga el análisis: un paso anterior puede haber guardado puntuaciones.
      const fresh = (await deps.analyses.systemGet(analysisId))!;
      const outcome = await handlers[key]({ analysis: fresh.analysis, paper: fresh.paper, llmConnected: deps.llmConnected, extracted }, deps);
      await deps.analyses.systemSetStep(analysisId, key, { status: outcome.status, message: outcome.message ?? null, finishedAt: now() });
    } catch (err) {
      deps.log?.(`analysis ${analysisId} step ${key} failed`, err);
      // Errores del proveedor de IA: mensaje apto para el usuario. El resto: motivo técnico
      // breve y saneado (sin URLs de conexión ni claves) para poder diagnosticarlo.
      const userMessage = err instanceof LLMError ? err.message : `This step failed: ${technicalReason(err)}`;
      await deps.analyses.systemSetStep(analysisId, key, { status: "FAILED", message: userMessage, finishedAt: now() });
      await deps.analyses.systemSetStatus(analysisId, "FAILED", {
        errorMessage:
          err instanceof LLMError && err.kind === "auth"
            ? "The AI provider rejected the API key. Check OPENAI_API_KEY in the server settings, then retry."
            : `The analysis stopped at step "${key}": ${userMessage} Completed steps were saved; it can be resumed.`,
      });
      return;
    }
  }

  await deps.analyses.systemSetStatus(analysisId, "COMPLETED", { completedAt: now() });
}
