// Anatomía Patológica — primera especialidad.
// La detección es heurística (palabras clave) y se etiqueta como HEURISTIC.
// En Fase 7 el StudyDesignService puede confirmarla con el LLM.

import type { SpecialtyModule } from "../types";

const PATHOLOGY_TERMS: RegExp[] = [
  /immunohistochem\w*/i,
  /histopatholog\w*/i,
  /\bhistolog(?:y|ic|ical)\b/i,
  /hematoxylin|\bH&E\b/i,
  /\bWHO classification\b/i,
  /\btumou?r grad(?:e|ing)\b/i,
  /\b(?:p|yp)?TNM\b/,
  /lymphovascular invasion/i,
  /perineural invasion/i,
  /surgical margins?|resection margins?|margin status/i,
  /tumou?r budding/i,
  /\bFISH\b|in situ hybridi[sz]ation/i,
  /next[- ]generation sequencing|\bNGS\b/i,
  /\bKi-?67\b|\bPD-L1\b|\bHER2\b|mismatch repair|\bMMR\b/i,
  /tissue microarray|\bTMA\b/i,
  /whole[- ]slide imag\w*|digital pathology/i,
  /\bcytolog\w*|\bcytopatholog\w*/i,
  /frozen section/i,
  /\bclone\b[^.]{0,40}\b(?:Dako|Ventana|Leica|Agilent|Roche)\b/i,
];

/** Términos distintos necesarios para considerar el artículo "de patología". */
const MIN_DISTINCT_MATCHES = 3;

export const pathologyModule: SpecialtyModule = {
  slug: "pathology",
  name: "Anatomía Patológica",
  schemaVersion: "1.0.0",
  sections: [
    {
      key: "histopathology",
      title: "Histopathology",
      fields: [
        { key: "diagnostic_criteria", label: "Diagnostic criteria" },
        { key: "who_classification", label: "WHO classification" },
        { key: "grading", label: "Grading" },
        { key: "staging", label: "Staging" },
        { key: "histologic_patterns", label: "Histologic patterns" },
      ],
    },
    {
      key: "immunohistochemistry",
      title: "Immunohistochemistry",
      fields: [
        { key: "antibody", label: "Antibody" },
        { key: "clone", label: "Clone" },
        { key: "platform", label: "Platform" },
        { key: "controls", label: "Controls" },
        { key: "scoring", label: "Scoring" },
        { key: "cutoff", label: "Cutoff" },
        { key: "positivity", label: "Positivity" },
        { key: "reproducibility", label: "Reproducibility (inter/intra-observer)" },
      ],
    },
    {
      key: "molecular",
      title: "Molecular pathology",
      fields: [
        { key: "biomarker", label: "Biomarker" },
        { key: "technique", label: "Technique" },
        { key: "validation", label: "Validation" },
        { key: "sensitivity", label: "Sensitivity" },
        { key: "specificity", label: "Specificity" },
      ],
    },
    {
      key: "oncologic",
      title: "Oncologic pathology",
      fields: [
        { key: "tnm", label: "TNM" },
        { key: "margins", label: "Margins" },
        { key: "lvi", label: "Lymphovascular invasion" },
        { key: "pni", label: "Perineural invasion" },
        { key: "lymph_nodes", label: "Lymph nodes" },
        { key: "prognostic_factors", label: "Prognostic factors" },
        { key: "predictive_biomarkers", label: "Predictive biomarkers" },
      ],
    },
  ],
  detect(text) {
    const matchedTerms = PATHOLOGY_TERMS.flatMap((re) => {
      const m = text.match(re);
      return m ? [m[0]] : [];
    });
    return {
      matches: matchedTerms.length >= MIN_DISTINCT_MATCHES,
      matchedTerms,
      provenance: "HEURISTIC",
    };
  },
};
