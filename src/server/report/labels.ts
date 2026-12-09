import type { ScoreDimension } from "@/types/analysis";

export const DIMENSION_LABELS: Record<ScoreDimension, string> = {
  methodology: "Methodology",
  statistics: "Statistical validity",
  bias: "Risk of bias (higher = lower risk)",
  internalValidity: "Internal validity",
  externalValidity: "External validity",
  originality: "Originality",
  clinicalRelevance: "Clinical relevance",
  globalRelevance: "Global relevance",
};
