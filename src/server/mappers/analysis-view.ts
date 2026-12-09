import { getSpecialty } from "@/specialties/registry";
import type { AnalysisRecord, PaperWithFile, StoredEvaluation } from "@/server/repositories/types";
import type { AnalysisView } from "@/types/view";

// Filas de BD → modelo de vista del informe.

export function toAnalysisView({ analysis, paper, evaluation }: { analysis: AnalysisRecord; paper: PaperWithFile; evaluation: StoredEvaluation }): AnalysisView {
  return {
    id: analysis.id,
    mode: analysis.mode,
    isSample: analysis.isSample,
    status: analysis.status,
    createdAt: analysis.createdAt.toISOString(),
    paper: {
      // Sin título en el PDF se muestra el nombre del archivo, identificado como tal.
      title: paper.title ?? (paper.file ? `File: ${paper.file.originalName}` : null),
      authors: paper.authors,
      journal: paper.journal,
      year: paper.year,
      doi: paper.doi,
      pmid: paper.pmid,
      abstract: paper.abstract,
      studyDesign: paper.studyType,
      specialty: paper.specialtySlug ? getSpecialty(paper.specialtySlug)?.name ?? paper.specialtySlug : null,
    },
    overallScore: analysis.overallScore,
    evidenceLevel: analysis.evidenceLevel,
    scores: analysis.scores,
    trust: evaluation.trust,
    findings: evaluation.findings,
    claims: evaluation.claims,
    statistics: evaluation.statistics,
    bias: evaluation.bias,
    relevance: evaluation.relevance,
    specialtyReview: evaluation.specialtyReview,
    references: evaluation.references,
    extraction: analysis.extractionSummary,
    classification: analysis.designClassification,
  };
}
