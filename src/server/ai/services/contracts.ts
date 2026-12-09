// Contratos de los servicios de evaluación. Cada servicio tiene una sola
// responsabilidad, su propio prompt (src/server/ai/prompts/) y su propio
// esquema de salida. El pipeline (src/server/pipeline/) los orquesta.
//
// Regla: un servicio que no puede evaluar algo devuelve null /
// NOT_ASSESSABLE. Nunca inventa un valor para "llenar" la UI.

import type {
  ClaimAssessment,
  ConfidenceLevel,
  DataProvenance,
  DimensionScores,
  FindingType,
  Severity,
  Sourced,
  StatisticalItemKey,
  StudyDesign,
  TrafficLight,
} from "../../../types/analysis";
import type { LiteratureRecord } from "../../literature/types";

// ── Entrada común ──────────────────────────────────────────────

export interface ExtractedPaper {
  title: Sourced<string | null>;
  authors: Sourced<string[]>;
  journal: Sourced<string | null>;
  year: Sourced<number | null>;
  doi: Sourced<string | null>;
  pmid: Sourced<string | null>;
  abstract: Sourced<string | null>;
  /** Secciones detectadas (sin resumen ni referencias). kind: introduction|methods|results|discussion|conclusions|case|null. */
  sections: { heading: string; kind: string | null; text: string; pageStart: number }[];
  /** Texto antes del primer encabezado (portada). */
  frontMatter: string;
  /** Cuerpo sin referencias: lo que se evalúa. Si no hay encabezados, todo el texto. */
  bodyText: string;
  /** Bibliografía: se excluye del análisis para no confundir lo citado con lo hecho. */
  referencesText: string;
  fullText: string;
  pages: string[];
  pageCount: number;
}

export interface FindingDraft {
  type: FindingType;
  severity: Severity;
  category: string;
  title: string;
  description: string;
  evidenceQuote?: string;
  pageNumber?: number;
  provenance: DataProvenance;
}

// ── Servicios ─────────────────────────────────────────────────

export interface PaperExtractionService {
  /** Texto + metadatos. Fase 6: sin LLM (pdf parser + regex DOI/PMID). */
  extract(pdf: Uint8Array): Promise<ExtractedPaper>;
}

export interface DesignEvidence {
  /** Frase encontrada en el artículo. */
  term: string;
  location: "title" | "abstract" | "body";
  quote: string;
  page?: number;
}

export interface StudyDesignResult {
  design: Sourced<StudyDesign>;
  /** Guías de reporte aplicables: CONSORT, STROBE, STARD, TRIPOD, REMARK, PRISMA, CARE… */
  reportingGuidelines: string[];
  specialtySlug: string | null; // "pathology" si el detector lo identifica
  specialtyTerms: string[];
  confidence: ConfidenceLevel;
  evidence: DesignEvidence[];
  /** Segundo diseño más probable, si estuvo cerca. */
  alternative: StudyDesign | null;
}
export interface StudyDesignService {
  classify(paper: ExtractedPaper): Promise<StudyDesignResult>;
}

export interface MethodologyResult {
  score: number | null;
  internalValidityScore: number | null;
  externalValidityScore: number | null;
  findings: FindingDraft[];
}
export interface MethodologyService {
  evaluate(paper: ExtractedPaper, design: StudyDesignResult): Promise<MethodologyResult>;
}

export interface StatisticalItemResult {
  key: StatisticalItemKey;
  reported: string | null;
  assessment: TrafficLight;
  explanation: string;
  provenance: DataProvenance;
}
export interface StatisticalAuditService {
  audit(
    paper: ExtractedPaper,
    design: StudyDesignResult,
  ): Promise<{ score: number | null; items: StatisticalItemResult[]; findings: FindingDraft[] }>;
}

export interface BiasDomainResult {
  domain: string;
  isStudySpecific: boolean;
  judgement: TrafficLight;
  explanation: string;
  provenance: DataProvenance;
}
export interface BiasDetectionService {
  detect(
    paper: ExtractedPaper,
    design: StudyDesignResult,
  ): Promise<{ score: number | null; domains: BiasDomainResult[]; findings: FindingDraft[] }>;
}

export interface ClaimResult {
  claimText: string;
  evidenceText: string | null;
  assessment: ClaimAssessment;
  rationale: string;
  pageNumber?: number;
  provenance: DataProvenance;
}
/** Coherencia resultados ↔ conclusiones (Claims vs Evidence). */
export interface ConclusionsService {
  evaluate(paper: ExtractedPaper): Promise<{ claims: ClaimResult[]; conclusionsJustified: boolean | null }>;
}

export interface RelevanceResult {
  globalImpactScore: number | null;
  novelty: number | null;
  clinicalRelevance: number | null;
  internationalRelevance: number | null;
  practiceChangingPotential: number | null;
  consistencyWithEvidence: number | null;
  originalityScore: number | null;
  narrative: string | null;
  provenance: DataProvenance;
}
export interface RelevanceService {
  assess(paper: ExtractedPaper, related: LiteratureRecord[]): Promise<RelevanceResult>;
}

export interface EvidenceComparisonService {
  /** Busca literatura relacionada en fuentes verificables. Nunca genera referencias. */
  findRelated(paper: ExtractedPaper, design: StudyDesignResult): Promise<LiteratureRecord[]>;
}

/** Ver src/specialties/types.ts: cada especialidad implementa su propio servicio. */
export type { SpecialtyReviewService as PathologyServiceContract } from "../../../specialties/types";

export interface ScoringInput {
  design: StudyDesign;
  dimensions: DimensionScores;
  criticalConcerns: number;
}
export interface ScoringResult {
  overallScore: number | null;
  evidenceLevel: string | null;
  trustLevel: ConfidenceLevel | null;
  /** Dimensiones que faltaron; la UI lo explica. */
  missingDimensions: string[];
}
export interface ScoringService {
  score(input: ScoringInput): ScoringResult;
}

export interface ReportService {
  /** Construye el modelo del informe (12 secciones) a partir de un análisis guardado. */
  build(analysisId: string, userId: string): Promise<unknown>;
  render(model: unknown, format: "PDF" | "DOCX"): Promise<Uint8Array>;
}
