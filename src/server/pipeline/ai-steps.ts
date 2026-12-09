// Pasos 3–7 con IA. Cada paso guarda su parte de inmediato (reanudable) y
// deja en el mensaje del paso lo que hizo, incluidas citas descartadas.

import { buildQuoteIndex, type QuoteIndex } from "@/server/ai/evidence";
import { paperContext, type SectionKind } from "@/server/ai/context";
import { detectBias } from "@/server/ai/services/bias";
import { evaluateConclusions } from "@/server/ai/services/conclusions";
import { appraiseMethodology } from "@/server/ai/services/methodology";
import { reviewSpecialty } from "@/server/ai/services/pathology";
import { assessRelevance } from "@/server/ai/services/relevance";
import { auditStatistics } from "@/server/ai/services/statistics";
import type { LLMProvider } from "@/server/ai/types";
import { findRelatedEvidence, toReference } from "@/server/literature/service";
import type { StoredEvaluation } from "@/server/repositories/types";
import { getSpecialty } from "@/specialties/registry";
import type { DimensionScores, StepKey } from "@/types/analysis";
import type { FindingView } from "@/types/view";
import type { PipelineDeps, StepContext, StepHandler, StepOutcome } from "./runAnalysis";

type Patch = Partial<Omit<StoredEvaluation, "findings">> & { findings?: FindingView[]; category?: string };

async function save(ctx: StepContext, deps: PipelineDeps, patch: Patch, scores: Partial<DimensionScores>) {
  const current = await deps.analyses.systemGetEvaluation(ctx.analysis.id);
  const { findings, category, ...rest } = patch;
  const merged: StoredEvaluation = {
    ...current,
    ...rest,
    // Los hallazgos de esta categoría se reemplazan; los de otras se conservan.
    findings: findings ? [...current.findings.filter((f) => f.category !== category), ...findings] : current.findings,
  };
  await deps.analyses.systemSaveEvaluation(ctx.analysis.id, merged);
  await deps.analyses.systemSaveScores(ctx.analysis.id, {
    scores: { ...ctx.analysis.scores, ...scores },
    overallScore: null,
    evidenceLevel: null,
  });
}

const fmt = (label: string, score: number | null | undefined) => (score == null ? `${label}: not assessable` : `${label} ${score}/100`);
const dropped = (n: number) => (n ? ` ${n} quote(s) not found in the PDF were removed.` : "");
const truncNote = (t: boolean) => (t ? " Long paper: text was truncated." : "");

export function createAiHandlers(llm: LLMProvider): Partial<Record<StepKey, StepHandler>> {
  let quoteIndex: QuoteIndex | undefined;
  const prepare = async (ctx: StepContext, kinds: SectionKind[] | "all") => {
    const paper = await ctx.extracted();
    quoteIndex ??= buildQuoteIndex(paper.pages);
    const { text, truncated } = paperContext(paper, ctx.analysis.designClassification, kinds);
    return { svc: { llm, quotes: quoteIndex }, input: text, truncated };
  };

  return {
    EXTRACTING_METHODOLOGY: async (ctx, deps): Promise<StepOutcome> => {
      const { svc, input, truncated } = await prepare(ctx, ["introduction", "methods", "case", "results"]);
      const r = await appraiseMethodology(svc, input);
      let extra = "";
      const module = ctx.analysis.designClassification?.specialtySlug ? getSpecialty(ctx.analysis.designClassification.specialtySlug) : undefined;
      const specialtyReview = module ? await reviewSpecialty(svc, module, input) : undefined;
      if (module) extra = ` ${module.name} review completed.`;
      await save(ctx, deps, { findings: r.findings, category: "methodology", ...(specialtyReview && { specialtyReview }) }, r.scores);
      return { status: "DONE", message: `${fmt("Methodology", r.scores.methodology)}.${extra}${dropped(r.droppedQuotes)}${truncNote(truncated)}` };
    },
    EVALUATING_STATISTICS: async (ctx, deps) => {
      const { svc, input, truncated } = await prepare(ctx, ["methods", "results"]);
      const r = await auditStatistics(svc, input);
      await save(ctx, deps, { statistics: r.items, findings: r.findings, category: "statistics" }, { statistics: r.score });
      const red = r.items.filter((i) => i.assessment === "RED").length;
      return { status: "DONE", message: `${fmt("Statistics", r.score)}; ${red} item(s) flagged red.${dropped(r.droppedQuotes)}${truncNote(truncated)}` };
    },
    DETECTING_BIAS: async (ctx, deps) => {
      const { svc, input, truncated } = await prepare(ctx, ["methods", "results", "discussion"]);
      const r = await detectBias(svc, input);
      await save(ctx, deps, { bias: r.items, findings: r.findings, category: "bias" }, { bias: r.score });
      const high = r.items.filter((i) => i.judgement === "RED").length;
      return { status: "DONE", message: `${fmt("Bias protection", r.score)}; ${high} domain(s) at high risk.${dropped(r.droppedQuotes)}${truncNote(truncated)}` };
    },
    EVALUATING_CONCLUSIONS: async (ctx, deps) => {
      const { svc, input, truncated } = await prepare(ctx, "all");
      const r = await evaluateConclusions(svc, input);
      const current = await deps.analyses.systemGetEvaluation(ctx.analysis.id);
      await save(ctx, deps, { claims: r.claims, trust: { ...current.trust, ...r.trust }, findings: r.findings, category: "conclusions" }, {});
      const notSupported = r.claims.filter((c) => c.assessment === "NOT_SUPPORTED").length;
      return { status: "DONE", message: `${r.claims.length} claim(s) checked; ${notSupported} not supported.${dropped(r.droppedQuotes)}${truncNote(truncated)}` };
    },
    ASSESSING_RELEVANCE: async (ctx, deps) => {
      const { svc, input, truncated } = await prepare(ctx, ["introduction", "discussion", "conclusions"]);
      const related = deps.literature ? await findRelatedEvidence(deps.literature, await ctx.extracted()) : null;
      const records = related?.records ?? [];
      const r = await assessRelevance(svc, input, records);
      const relationOf = new Map(r.relations.map((x) => [x.index, x]));
      // Solo se guardan registros recuperados; los que el modelo juzga no relevantes se omiten.
      const references = [
        ...(related?.registrations ?? []).map((x) => toReference(x, "REGISTRATION")),
        ...records.flatMap((x, i) => {
          const rel = relationOf.get(i);
          if (!rel && r.relations.length) return [];
          return [toReference(x, rel?.relation ?? "RELATED", rel?.note)];
        }),
      ];
      await save(ctx, deps, { relevance: r.relevance, references }, r.scores);
      const failed = related?.errors.length ? ` Unavailable: ${related.errors.join(", ")}.` : "";
      const lit = related ? `${records.length} related record(s) retrieved` : "literature search disabled";
      return { status: "DONE", message: `${fmt("Global impact", r.relevance.globalImpactScore)} · ${lit}.${failed}${truncNote(truncated)}` };
    },
  };
}
