// Modelo de vista del informe. La UI consume SOLO este tipo.
// Fase 2: lo alimentan los fixtures DEMO (src/demo/fixtures.ts).
// Fase 5: un mapper convierte las filas de Prisma en este mismo tipo.

import type {
  AnalysisMode,
  AnalysisStatus,
  ClaimAssessment,
  ConfidenceLevel,
  DataProvenance,
  DimensionScores,
  FindingType,
  Severity,
  StatisticalItemKey,
  StudyDesign,
  TrafficLight,
} from "./analysis";
import type { SpecialtyReview } from "@/specialties/types";
import type { DesignClassification, ExtractionSummary } from "./extraction";

export interface PaperView {
  title: string | null;
  authors: string[];
  journal: string | null;
  year: number | null;
  doi: string | null;
  pmid: string | null;
  abstract: string | null;
  studyDesign: StudyDesign;
  specialty: string | null;
}

export interface FindingView {
  id: string;
  /** Servicio que lo generó: methodology, statistics, bias, conclusions… */
  category?: string;
  type: FindingType;
  severity: Severity;
  title: string;
  description: string;
  evidenceQuote?: string;
  pageNumber?: number;
  provenance: DataProvenance;
}

export interface ClaimView {
  id: string;
  claim: string;
  evidence: string | null;
  assessment: ClaimAssessment;
  rationale: string;
  provenance: DataProvenance;
}

export interface StatItemView {
  key: StatisticalItemKey;
  label: string;
  reported: string | null;
  assessment: TrafficLight;
  explanation: string;
  provenance: DataProvenance;
}

export interface BiasItemView {
  domain: string;
  label: string;
  isStudySpecific: boolean;
  judgement: TrafficLight;
  explanation: string;
  provenance: DataProvenance;
}

export interface RelevanceView {
  globalImpactScore: number | null;
  dimensions: { key: string; label: string; score: number | null }[];
  narrative: string | null;
  provenance: DataProvenance;
}

export interface TrustView {
  level: ConfidenceLevel | null;
  mainStrength: string | null;
  mainLimitation: string | null;
  mainBiasRisk: string | null;
  conclusionsJustified: boolean | null;
  conclusionsNote: string | null;
}

export interface ReferenceView {
  id: string;
  citation: string;
  source: string;
  doi?: string;
  pmid?: string;
  url?: string;
  /** Relación con el artículo evaluado. REGISTRATION = su propio registro de ensayo. */
  relation?: "SUPPORTS" | "CONTRADICTS" | "RELATED" | "REGISTRATION";
  note?: string;
}

export interface AnalysisView {
  id: string;
  mode: AnalysisMode;
  /** Registro de ejemplo: todo su contenido es DEMO_FIXTURE. */
  isSample: boolean;
  status: AnalysisStatus;
  createdAt: string; // ISO
  paper: PaperView;
  overallScore: number | null;
  evidenceLevel: string | null;
  scores: DimensionScores;
  trust: TrustView;
  findings: FindingView[];
  claims: ClaimView[];
  statistics: StatItemView[];
  bias: BiasItemView[];
  relevance: RelevanceView | null;
  specialtyReview: SpecialtyReview | null;
  references: ReferenceView[];
  /** Fase 6: qué se extrajo del PDF y cómo se clasificó (null en los ejemplos DEMO). */
  extraction: ExtractionSummary | null;
  classification: DesignClassification | null;
}

/** Fila resumida para dashboard y biblioteca. */
export interface AnalysisSummary {
  id: string;
  mode: AnalysisMode;
  isSample: boolean;
  status: AnalysisStatus;
  createdAt: string;
  title: string | null;
  studyDesign: StudyDesign;
  specialty: string | null;
  specialtySlug: string | null;
  overallScore: number | null;
  evidenceLevel: string | null;
  scores: DimensionScores;
  criticalConcerns: number;
}
