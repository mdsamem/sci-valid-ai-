// ScoringService v0.1 — determinista, sin IA.
// El LLM evalúa cada dimensión; este módulo SOLO combina. Así la
// puntuación global es reproducible, auditable y versionada.
//
// IMPORTANTE: es una escala interna de la plataforma, inspirada en la
// jerarquía de evidencia y en la lógica de GRADE, pero NO es una
// certificación GRADE. Los pesos son provisionales y deben calibrarse.

import type { ConfidenceLevel, DimensionScores, ScoreDimension, StudyDesign } from "../../types/analysis";
import type { ScoringInput, ScoringResult, ScoringService } from "../ai/services/contracts";

export const SCORING_VERSION = "0.1.0";

type Weights = Record<ScoreDimension, number>;

const BASE_WEIGHTS: Weights = {
  methodology: 0.2,
  statistics: 0.15,
  bias: 0.15,
  internalValidity: 0.15,
  externalValidity: 0.1,
  originality: 0.05,
  clinicalRelevance: 0.1,
  globalRelevance: 0.1,
};

/** Ajustes por diseño: en estudios diagnósticos/pronósticos pesa más la estadística. */
const DESIGN_OVERRIDES: Partial<Record<StudyDesign, Partial<Weights>>> = {
  DIAGNOSTIC_ACCURACY: { statistics: 0.2, externalValidity: 0.05 },
  PROGNOSTIC_MODEL: { statistics: 0.2, externalValidity: 0.05 },
  LABORATORY_VALIDATION: { statistics: 0.2, clinicalRelevance: 0.05 },
};

/** Techo de nivel de evidencia según diseño (el diseño limita la certeza). */
type EvidenceTier = "HIGH" | "MODERATE" | "LOW" | "VERY_LOW";
const DESIGN_CEILING: Record<StudyDesign, EvidenceTier> = {
  META_ANALYSIS: "HIGH",
  SYSTEMATIC_REVIEW: "HIGH",
  RANDOMIZED_CONTROLLED_TRIAL: "HIGH",
  DIAGNOSTIC_ACCURACY: "HIGH",
  GUIDELINE: "HIGH",
  NON_RANDOMIZED_TRIAL: "MODERATE",
  PROSPECTIVE_COHORT: "MODERATE",
  RETROSPECTIVE_COHORT: "MODERATE",
  PROGNOSTIC_MODEL: "MODERATE",
  LABORATORY_VALIDATION: "MODERATE",
  CASE_CONTROL: "LOW",
  CROSS_SECTIONAL: "LOW",
  CASE_SERIES: "VERY_LOW",
  CASE_REPORT: "VERY_LOW",
  NARRATIVE_REVIEW: "VERY_LOW",
  BASIC_SCIENCE: "VERY_LOW",
  OTHER: "LOW",
  UNKNOWN: "VERY_LOW",
};

const TIER_ORDER: EvidenceTier[] = ["VERY_LOW", "LOW", "MODERATE", "HIGH"];
const TIER_LABEL: Record<EvidenceTier, string> = {
  HIGH: "High-quality evidence",
  MODERATE: "Moderate-quality evidence",
  LOW: "Low-quality evidence",
  VERY_LOW: "Very low-quality evidence",
};

/** Por debajo de esta fracción de peso evaluado no se emite puntuación global. */
const MIN_ASSESSED_WEIGHT = 0.6;
const CRITICAL_PENALTY = 5;
const MAX_CRITICAL_PENALTY = 15;

function tierFromScore(score: number): EvidenceTier {
  if (score >= 80) return "HIGH";
  if (score >= 65) return "MODERATE";
  if (score >= 50) return "LOW";
  return "VERY_LOW";
}

export function computeScore({ design, dimensions, criticalConcerns }: ScoringInput): ScoringResult {
  const weights: Weights = { ...BASE_WEIGHTS, ...DESIGN_OVERRIDES[design] };
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  let weighted = 0;
  let assessedWeight = 0;
  const missingDimensions: string[] = [];
  for (const dim of Object.keys(weights) as ScoreDimension[]) {
    const v = (dimensions as DimensionScores)[dim];
    if (v == null) {
      missingDimensions.push(dim);
      continue;
    }
    weighted += clamp(v) * weights[dim];
    assessedWeight += weights[dim];
  }

  if (assessedWeight / totalWeight < MIN_ASSESSED_WEIGHT) {
    return { overallScore: null, evidenceLevel: null, trustLevel: null, missingDimensions };
  }

  const penalty = Math.min(criticalConcerns * CRITICAL_PENALTY, MAX_CRITICAL_PENALTY);
  const overallScore = Math.round(clamp(weighted / assessedWeight - penalty));

  const byScore = tierFromScore(overallScore);
  const ceiling = DESIGN_CEILING[design];
  const tier = TIER_ORDER.indexOf(byScore) <= TIER_ORDER.indexOf(ceiling) ? byScore : ceiling;

  return {
    overallScore,
    evidenceLevel: TIER_LABEL[tier],
    trustLevel: tier as ConfidenceLevel,
    missingDimensions,
  };
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export const scoringService: ScoringService = { score: computeScore };
