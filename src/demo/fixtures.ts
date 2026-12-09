// ─────────────────────────────────────────────────────────────
// DATOS DEMO. No corresponden a ningún artículo real.
// Sirven para construir y revisar la interfaz (Fase 2–3).
// Todo lleva mode: "DEMO" y provenance: "DEMO_FIXTURE"; la UI muestra
// el DemoBanner en cualquier vista que los use.
// ─────────────────────────────────────────────────────────────

import { computeScore } from "@/server/scoring/scoring";
import { pathologyModule } from "@/specialties/pathology/module";
import type { SpecialtyReview } from "@/specialties/types";
import type { DimensionScores } from "@/types/analysis";
import type { AnalysisSummary, AnalysisView } from "@/types/view";

const P = "DEMO_FIXTURE" as const;

const scores: DimensionScores = {
  methodology: 91,
  statistics: 84,
  bias: 79,
  internalValidity: 90,
  externalValidity: 86,
  originality: 93,
  clinicalRelevance: 90,
  globalRelevance: 87,
};

const scored = computeScore({ design: "PROGNOSTIC_MODEL", dimensions: scores, criticalConcerns: 1 });

const reported: Record<string, string | null> = {
  diagnostic_criteria: "Demo: criteria stated in methods",
  who_classification: "Demo: current WHO edition cited",
  grading: "Demo: three-tier grading",
  staging: "Demo: pTNM reported",
  histologic_patterns: null,
  antibody: "Demo: antibody named",
  clone: null,
  platform: "Demo: automated stainer named",
  controls: "Demo: external positive control only",
  scoring: "Demo: semi-quantitative score",
  cutoff: "Demo: cutoff chosen post hoc",
  positivity: "Demo: defined",
  reproducibility: null,
};

const pathologyReview: SpecialtyReview = {
  specialtySlug: pathologyModule.slug,
  schemaVersion: pathologyModule.schemaVersion,
  provenance: P,
  sections: pathologyModule.sections.map((s) => ({
    key: s.key,
    title: s.title,
    fields: s.fields.map((f) => {
      const value = reported[f.key];
      if (value === undefined) return { key: f.key, label: f.label, reported: null, assessment: "NOT_APPLICABLE" as const };
      if (value === null) return { key: f.key, label: f.label, reported: null, assessment: "NOT_REPORTED" as const };
      const partial = f.key === "controls" || f.key === "cutoff";
      return { key: f.key, label: f.label, reported: value, assessment: partial ? ("PARTIAL" as const) : ("ADEQUATE" as const) };
    }),
  })),
};

export const DEMO_ANALYSIS: AnalysisView = {
  id: "demo",
  mode: "DEMO",
  isSample: true,
  status: "COMPLETED",
  createdAt: "2026-12-01T10:00:00.000Z",
  paper: {
    title: "Demo paper — illustrative sample (not a real article)",
    authors: ["Demo Author A", "Demo Author B"],
    journal: null,
    year: null,
    doi: null,
    pmid: null,
    abstract: null,
    studyDesign: "PROGNOSTIC_MODEL",
    specialty: "Anatomía Patológica",
  },
  overallScore: scored.overallScore,
  evidenceLevel: scored.evidenceLevel,
  scores,
  trust: {
    level: "MODERATE",
    mainStrength: "Clear definition of the primary outcome.",
    mainLimitation: "External validation was not performed.",
    mainBiasRisk: "Possible selection bias from a single-centre retrospective cohort.",
    conclusionsJustified: null,
    conclusionsNote: "Partially: the prognostic claim exceeds what an internally validated model can support.",
  },
  findings: [
    { id: "f1", type: "STRENGTH", severity: "LOW", title: "Clear definition of the primary outcome.", description: "Demo text: the outcome and its time horizon are defined before the analysis.", provenance: P },
    { id: "f2", type: "STRENGTH", severity: "LOW", title: "Blinded histologic review.", description: "Demo text: slides reviewed without access to outcome data.", provenance: P },
    { id: "f3", type: "LIMITATION", severity: "MODERATE", title: "External validation was not performed.", description: "Demo text: performance is reported only in the development cohort.", provenance: P },
    { id: "f4", type: "LIMITATION", severity: "MODERATE", title: "IHC cutoff selected after seeing the data.", description: "Demo text: data-driven cutoffs tend to overestimate prognostic value.", provenance: P },
    { id: "f5", type: "CRITICAL_CONCERN", severity: "CRITICAL", title: "The number of predictors appears high relative to the sample size.", description: "Demo text: few events per candidate predictor raises the risk of overfitting.", provenance: P },
  ],
  claims: [
    { id: "c1", claim: "Demo claim: the marker is associated with worse survival.", evidence: "Demo: hazard ratio with confidence interval reported.", assessment: "SUPPORTED", rationale: "Demo: effect size and precision are reported.", provenance: P },
    { id: "c2", claim: "Demo claim: the model is ready for clinical use.", evidence: "Demo: internal validation only.", assessment: "PARTIALLY_SUPPORTED", rationale: "Demo: no external or temporal validation.", provenance: P },
    { id: "c3", claim: "Demo claim: the marker outperforms standard staging.", evidence: null, assessment: "NOT_SUPPORTED", rationale: "Demo: no direct comparison against staging is presented.", provenance: P },
  ],
  statistics: [
    { key: "sample_size", label: "Sample size", reported: "Demo: no a priori calculation", assessment: "AMBER", explanation: "Demo: sample size justified post hoc.", provenance: P },
    { key: "statistical_tests", label: "Statistical tests", reported: "Demo: Cox regression, log-rank", assessment: "GREEN", explanation: "Demo: appropriate for time-to-event data.", provenance: P },
    { key: "confidence_intervals", label: "Confidence intervals", reported: "Demo: 95% CI reported", assessment: "GREEN", explanation: "Demo: reported for main estimates.", provenance: P },
    { key: "p_values", label: "P-values", reported: "Demo: exact values", assessment: "GREEN", explanation: "Demo: interpreted alongside effect sizes.", provenance: P },
    { key: "effect_sizes", label: "Effect sizes", reported: "Demo: hazard ratios", assessment: "GREEN", explanation: "Demo: reported with precision.", provenance: P },
    { key: "multivariable_analysis", label: "Multivariable analysis", reported: "Demo: adjusted model", assessment: "AMBER", explanation: "Demo: variable selection method not specified.", provenance: P },
    { key: "missing_data", label: "Missing data", reported: null, assessment: "RED", explanation: "Demo: handling of missing data is not described.", provenance: P },
    { key: "subgroup_analysis", label: "Subgroup analysis", reported: null, assessment: "NOT_ASSESSABLE", explanation: "Demo: no subgroup analyses reported.", provenance: P },
    { key: "multiple_comparisons", label: "Multiple comparisons", reported: "Demo: several markers tested", assessment: "AMBER", explanation: "Demo: no correction described.", provenance: P },
    { key: "overfitting", label: "Possible overfitting", reported: "Demo: few events per predictor", assessment: "RED", explanation: "Demo: high risk without shrinkage or external validation.", provenance: P },
  ],
  bias: [
    { domain: "selection", label: "Selection bias", isStudySpecific: false, judgement: "AMBER", explanation: "Demo: single-centre retrospective inclusion.", provenance: P },
    { domain: "measurement", label: "Measurement bias", isStudySpecific: false, judgement: "GREEN", explanation: "Demo: blinded review by two pathologists.", provenance: P },
    { domain: "confounding", label: "Confounding", isStudySpecific: false, judgement: "AMBER", explanation: "Demo: treatment not included as covariate.", provenance: P },
    { domain: "attrition", label: "Attrition bias", isStudySpecific: false, judgement: "GREEN", explanation: "Demo: follow-up complete for most patients.", provenance: P },
    { domain: "reporting", label: "Reporting bias", isStudySpecific: false, judgement: "AMBER", explanation: "Demo: no registered protocol.", provenance: P },
    { domain: "publication", label: "Publication bias", isStudySpecific: false, judgement: "NOT_ASSESSABLE", explanation: "Demo: not assessable from a single study.", provenance: P },
    { domain: "preanalytical", label: "Pre-analytical variability (fixation)", isStudySpecific: true, judgement: "RED", explanation: "Demo: fixation time not reported for IHC.", provenance: P },
  ],
  relevance: {
    globalImpactScore: 87,
    dimensions: [
      { key: "novelty", label: "Novelty", score: 93 },
      { key: "clinical", label: "Clinical relevance", score: 90 },
      { key: "international", label: "International relevance", score: 82 },
      { key: "practice", label: "Practice-changing potential", score: 70 },
      { key: "consistency", label: "Consistency with existing evidence", score: null },
    ],
    narrative: "Demo text. In this sample, consistency with existing evidence is shown as not assessable.",
    provenance: P,
  },
  specialtyReview: pathologyReview,
  references: [],
  extraction: null,
  classification: null,
};

/** Variante DEMO derivada del ejemplo principal (para biblioteca y comparación). */
function variant(
  id: string,
  createdAt: string,
  title: string,
  design: AnalysisView["paper"]["studyDesign"],
  dims: DimensionScores,
  criticalConcerns: number,
  specialty: string | null = "Anatomía Patológica",
): AnalysisView {
  const s = computeScore({ design, dimensions: dims, criticalConcerns });
  const findings = DEMO_ANALYSIS.findings.filter((f) => f.type !== "CRITICAL_CONCERN" || criticalConcerns > 0);
  return {
    ...DEMO_ANALYSIS,
    id,
    createdAt,
    paper: { ...DEMO_ANALYSIS.paper, title, studyDesign: design, specialty },
    scores: dims,
    overallScore: s.overallScore,
    evidenceLevel: s.evidenceLevel,
    trust: { ...DEMO_ANALYSIS.trust, level: s.trustLevel },
    findings,
    specialtyReview: specialty ? DEMO_ANALYSIS.specialtyReview : null,
  };
}

export const DEMO_ANALYSES: AnalysisView[] = [
  DEMO_ANALYSIS,
  variant("demo-2", "2026-11-24T09:00:00.000Z", "Demo sample B — diagnostic accuracy (not a real article)", "DIAGNOSTIC_ACCURACY",
    { methodology: 78, statistics: 72, bias: 70, internalValidity: 76, externalValidity: 68, originality: 60, clinicalRelevance: 80, globalRelevance: 65 }, 0),
  variant("demo-3", "2026-11-18T09:00:00.000Z", "Demo sample C — case series (not a real article)", "CASE_SERIES",
    { methodology: 55, statistics: 48, bias: 50, internalValidity: 52, externalValidity: 45, originality: 75, clinicalRelevance: 70, globalRelevance: 55 }, 2),
  variant("demo-5", "2026-10-30T09:00:00.000Z", "Demo sample E — randomized trial, non-pathology (not a real article)", "RANDOMIZED_CONTROLLED_TRIAL",
    { methodology: 88, statistics: 86, bias: 85, internalValidity: 89, externalValidity: 74, originality: 62, clinicalRelevance: 84, globalRelevance: 80 }, 0, null),
];

const toSummary = (a: AnalysisView): AnalysisSummary => ({
  id: a.id,
  mode: a.mode,
  isSample: a.isSample,
  status: a.status,
  createdAt: a.createdAt,
  title: a.paper.title,
  studyDesign: a.paper.studyDesign,
  specialty: a.paper.specialty,
  specialtySlug: a.specialtyReview?.specialtySlug ?? null,
  overallScore: a.overallScore,
  evidenceLevel: a.evidenceLevel,
  scores: a.scores,
  criticalConcerns: a.findings.filter((f) => f.type === "CRITICAL_CONCERN").length,
});

const EMPTY_SCORES: DimensionScores = {
  methodology: null, statistics: null, bias: null, internalValidity: null,
  externalValidity: null, originality: null, clinicalRelevance: null, globalRelevance: null,
};

const PROCESSING_DEMO: AnalysisSummary =
  {
    id: "demo-4", mode: "DEMO", isSample: true, status: "PROCESSING", createdAt: "2026-12-08T09:00:00.000Z",
    title: "Demo sample D — processing", studyDesign: "UNKNOWN", specialty: null, specialtySlug: null,
    overallScore: null, evidenceLevel: null, scores: EMPTY_SCORES, criticalConcerns: 0,
  };

export const DEMO_SUMMARIES: AnalysisSummary[] = [...DEMO_ANALYSES.map(toSummary), PROCESSING_DEMO].sort((a, b) =>
  b.createdAt.localeCompare(a.createdAt),
);

/** Fuente de datos temporal. Fase 5 la sustituye por el repositorio. */
export function getDemoAnalysis(id: string): AnalysisView | undefined {
  return DEMO_ANALYSES.find((a) => a.id === id);
}

export const isDemoId = (id: string) => id.startsWith("demo");
