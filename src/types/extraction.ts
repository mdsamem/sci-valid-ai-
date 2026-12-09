// Resultado persistido de la Fase 6 (extracción + clasificación), en JSON.
import type { ConfidenceLevel, DataProvenance, StudyDesign } from "./analysis";

export const EXTRACTION_VERSION = "1.0.0";

export interface FieldSource {
  provenance: DataProvenance;
  page?: number;
  /** Texto de apoyo (p. ej. la línea donde se encontró el año). */
  quote?: string;
}

export interface ExtractionSummary {
  version: string;
  pageCount: number;
  wordCount: number;
  abstractFound: boolean;
  referencesFound: boolean;
  sections: { heading: string; kind: string | null; page: number }[];
  fields: Partial<Record<"title" | "authors" | "journal" | "year" | "doi" | "pmid" | "abstract", FieldSource>>;
  /** Fuentes externas que confirmaron los metadatos (Crossref, PubMed). */
  verifiedBy?: string[];
}

export interface DesignClassification {
  version: string;
  design: StudyDesign;
  confidence: ConfidenceLevel;
  provenance: DataProvenance;
  alternative: StudyDesign | null;
  reportingGuidelines: string[];
  evidence: { term: string; location: "title" | "abstract" | "body"; quote: string; page?: number }[];
  specialtySlug: string | null;
  specialtyTerms: string[];
}
