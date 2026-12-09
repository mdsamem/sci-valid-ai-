// Comparación de artículos. Determinista: solo usa las puntuaciones ya
// guardadas; no añade juicio nuevo. La explicación cita las dimensiones
// que más separan a los artículos.

import type { DimensionScores, ScoreDimension } from "@/types/analysis";
import type { AnalysisSummary } from "@/types/view";

export const COMPARE_ROWS: { key: "overall" | ScoreDimension; label: string }[] = [
  { key: "overall", label: "Overall score" },
  { key: "methodology", label: "Methodology" },
  { key: "statistics", label: "Statistics" },
  { key: "bias", label: "Risk of bias (higher = lower risk)" },
  { key: "originality", label: "Originality" },
  { key: "clinicalRelevance", label: "Clinical relevance" },
  { key: "globalRelevance", label: "Global relevance" },
];

/** Dimensiones que definen la calidad metodológica (no la relevancia). */
export const METHODOLOGICAL_DIMENSIONS: ScoreDimension[] = ["methodology", "statistics", "bias", "internalValidity"];

const LABEL: Record<ScoreDimension, string> = {
  methodology: "methodology",
  statistics: "statistical validity",
  bias: "protection against bias",
  internalValidity: "internal validity",
  externalValidity: "external validity",
  originality: "originality",
  clinicalRelevance: "clinical relevance",
  globalRelevance: "global relevance",
};

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;

export function methodologicalQuality(scores: DimensionScores): number | null {
  const vals = METHODOLOGICAL_DIMENSIONS.map((d) => scores[d]).filter((v): v is number => v != null);
  // Se exigen al menos 3 de 4 dimensiones para no comparar con datos incompletos.
  if (vals.length < 3) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export interface ComparisonVerdict {
  winnerId: string | null;
  quality: { id: string; value: number | null }[];
  explanation: string;
}

export function compareAnalyses(items: AnalysisSummary[]): ComparisonVerdict {
  const quality = items.map((a) => ({ id: a.id, value: methodologicalQuality(a.scores) }));
  const ranked = quality.filter((q): q is { id: string; value: number } => q.value != null).sort((a, b) => b.value - a.value);

  if (ranked.length < 2) {
    return { winnerId: null, quality, explanation: "Not enough methodological data to compare these papers." };
  }
  const [first, second] = ranked as [{ id: string; value: number }, { id: string; value: number }];
  if (first.value - second.value < 3) {
    return {
      winnerId: null,
      quality,
      explanation: `Methodological quality is comparable (${first.value} vs ${second.value}); differences of less than 3 points are not meaningful on this scale.`,
    };
  }

  const best = items.find((a) => a.id === first.id)!;
  const runner = items.find((a) => a.id === second.id)!;
  const gaps = METHODOLOGICAL_DIMENSIONS.map((d) => ({ d, gap: (best.scores[d] ?? 0) - (runner.scores[d] ?? 0), ok: best.scores[d] != null && runner.scores[d] != null }))
    .filter((g) => g.ok && g.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 2)
    .map((g) => `${LABEL[g.d]} (+${g.gap})`);

  const weaker = METHODOLOGICAL_DIMENSIONS.filter((d) => (best.scores[d] ?? 0) < (runner.scores[d] ?? 0)).map((d) => LABEL[d]);

  let explanation = `“${best.title ?? "Untitled"}” has the higher methodological quality (${first.value} vs ${second.value})`;
  explanation += gaps.length ? `, mainly due to ${gaps.join(" and ")}.` : ".";
  if (weaker.length) explanation += ` It scores lower on ${weaker.join(", ")}.`;
  if (best.criticalConcerns > 0) explanation += ` Note: it still has ${best.criticalConcerns} critical concern(s).`;
  return { winnerId: best.id, quality, explanation };
}

export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const list = (Array.isArray(raw) ? raw : raw ? raw.split(",") : []).map((s) => s.trim()).filter(Boolean);
  return [...new Set(list)].slice(0, MAX_COMPARE);
}
