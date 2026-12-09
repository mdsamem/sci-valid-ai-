// Tipos de dominio compartidos entre servidor y UI.
// Reflejan los enums de prisma/schema.prisma como uniones de strings para
// que la UI no dependa del cliente de Prisma.

export type AnalysisMode = "REAL" | "DEMO";
export type AnalysisStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type StepStatus = "PENDING" | "RUNNING" | "DONE" | "SKIPPED" | "FAILED";

export type DataProvenance =
  | "PDF_TEXT"
  | "HEURISTIC"
  | "LLM"
  | "EXTERNAL_API"
  | "USER_INPUT"
  | "DEMO_FIXTURE";

export type StudyDesign =
  | "RANDOMIZED_CONTROLLED_TRIAL"
  | "NON_RANDOMIZED_TRIAL"
  | "PROSPECTIVE_COHORT"
  | "RETROSPECTIVE_COHORT"
  | "CASE_CONTROL"
  | "CROSS_SECTIONAL"
  | "DIAGNOSTIC_ACCURACY"
  | "PROGNOSTIC_MODEL"
  | "CASE_SERIES"
  | "CASE_REPORT"
  | "SYSTEMATIC_REVIEW"
  | "META_ANALYSIS"
  | "NARRATIVE_REVIEW"
  | "GUIDELINE"
  | "LABORATORY_VALIDATION"
  | "BASIC_SCIENCE"
  | "OTHER"
  | "UNKNOWN";

export type FindingType = "STRENGTH" | "LIMITATION" | "CRITICAL_CONCERN";
export type Severity = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
export type TrafficLight = "GREEN" | "AMBER" | "RED" | "NOT_ASSESSABLE";
export type ClaimAssessment = "SUPPORTED" | "PARTIALLY_SUPPORTED" | "NOT_SUPPORTED" | "NOT_ASSESSABLE";
export type ConfidenceLevel = "HIGH" | "MODERATE" | "LOW" | "VERY_LOW";

/** Pasos visibles en la pantalla "Analyzing your paper...", en orden. */
export const ANALYSIS_STEPS = [
  { key: "READING_PAPER", label: "Reading paper" },
  { key: "IDENTIFYING_DESIGN", label: "Identifying study design" },
  { key: "EXTRACTING_METHODOLOGY", label: "Extracting methodology" },
  { key: "EVALUATING_STATISTICS", label: "Evaluating statistics" },
  { key: "DETECTING_BIAS", label: "Detecting bias" },
  { key: "EVALUATING_CONCLUSIONS", label: "Evaluating conclusions" },
  { key: "ASSESSING_RELEVANCE", label: "Assessing relevance" },
  { key: "GENERATING_REPORT", label: "Generating report" },
] as const;
export type StepKey = (typeof ANALYSIS_STEPS)[number]["key"];

/** Dimensiones puntuadas. `null` = no evaluable (nunca se rellena). */
export const SCORE_DIMENSIONS = [
  "methodology",
  "statistics",
  "bias", // mayor = menor riesgo de sesgo
  "internalValidity",
  "externalValidity",
  "originality",
  "clinicalRelevance",
  "globalRelevance",
] as const;
export type ScoreDimension = (typeof SCORE_DIMENSIONS)[number];
export type DimensionScores = Record<ScoreDimension, number | null>;

export const STATISTICAL_ITEM_KEYS = [
  "sample_size",
  "statistical_tests",
  "confidence_intervals",
  "p_values",
  "effect_sizes",
  "multivariable_analysis",
  "missing_data",
  "subgroup_analysis",
  "multiple_comparisons",
  "overfitting",
] as const;
export type StatisticalItemKey = (typeof STATISTICAL_ITEM_KEYS)[number];

export const CORE_BIAS_DOMAINS = [
  "selection",
  "measurement",
  "confounding",
  "attrition",
  "reporting",
  "publication",
] as const;

/** Valor acompañado de su procedencia: la UI la muestra siempre. */
export interface Sourced<T> {
  value: T;
  provenance: DataProvenance;
  /** Fragmento literal del PDF o identificador externo que lo respalda. */
  evidence?: { quote?: string; page?: number; externalId?: string };
}
