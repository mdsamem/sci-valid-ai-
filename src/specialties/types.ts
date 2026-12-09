// Módulo de especialidad. Añadir una especialidad = crear
// src/specialties/<slug>/ implementando este contrato y registrarla en
// registry.ts. No requiere migración (los datos van a SpecialtyReview.data).

import type { DataProvenance } from "../types/analysis";
import type { ExtractedPaper } from "../server/ai/services/contracts";

export interface SpecialtyDetection {
  matches: boolean;
  /** Términos que dispararon la detección, para mostrarlos al usuario. */
  matchedTerms: string[];
  provenance: DataProvenance;
}

export interface ReviewField {
  key: string;
  label: string;
  /** Lo que reporta el artículo, o null si no se reporta. */
  reported: string | null;
  assessment: "ADEQUATE" | "PARTIAL" | "NOT_REPORTED" | "NOT_APPLICABLE";
  note?: string;
}

export interface ReviewSection {
  key: string;
  title: string;
  fields: ReviewField[];
}

export interface SpecialtyReview {
  specialtySlug: string;
  schemaVersion: string;
  sections: ReviewSection[];
  provenance: DataProvenance;
}

export interface SpecialtyReviewService {
  review(paper: ExtractedPaper): Promise<SpecialtyReview>;
}

export interface SpecialtyModule {
  slug: string;
  name: string;
  schemaVersion: string;
  /** Estructura de la revisión (secciones y campos) para UI e informe. */
  sections: { key: string; title: string; fields: { key: string; label: string }[] }[];
  detect(text: string): SpecialtyDetection;
}
