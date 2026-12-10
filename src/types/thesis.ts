// Evaluación de temas de tesis para residentes. Todo el texto visible está
// en español. Las referencias proceden SOLO de búsquedas reales (PubMed,
// Europe PMC) con identificador verificable; la IA no aporta referencias.

export type ThesisStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";

export const THESIS_DESIGNS = [
  "No definido",
  "Transversal descriptivo",
  "Transversal analítico",
  "Cohorte retrospectiva",
  "Cohorte prospectiva",
  "Casos y controles",
  "Prueba diagnóstica",
  "Ensayo clínico",
  "Serie de casos",
  "Revisión sistemática",
  "Otro",
] as const;

export interface ThesisInput {
  title: string;
  question: string;
  objective: string;
  population: string | null;
  design: string | null;
  setting: string | null;
  expectedSample: string | null;
  timeframe: string | null;
  specialty: string | null;
  protocolText: string | null;
  protocolFileName: string | null;
}

export type FinerKey = "FACTIBLE" | "INTERESANTE" | "NOVEDOSO" | "ETICO" | "RELEVANTE";
export const FINER: { key: FinerKey; label: string; weight: number; help: string }[] = [
  { key: "FACTIBLE", label: "Factible", weight: 0.25, help: "Se puede completar con los casos, tiempo y recursos de una residencia." },
  { key: "INTERESANTE", label: "Interesante", weight: 0.15, help: "Interesa al residente, al servicio y a la comunidad de la especialidad." },
  { key: "NOVEDOSO", label: "Novedoso", weight: 0.2, help: "Aporta algo que la literatura existente no responde ya." },
  { key: "ETICO", label: "Ético", weight: 0.15, help: "Riesgo aceptable, consentimiento y confidencialidad resolubles." },
  { key: "RELEVANTE", label: "Relevante", weight: 0.25, help: "Su resultado cambiaría la práctica, el diagnóstico o la investigación futura." },
];

export type Traffic = "VERDE" | "AMARILLO" | "ROJO" | "SIN_DATOS";

export type ThesisVerdict = "RECOMENDADO" | "RECOMENDADO_CON_AJUSTES" | "REPLANTEAR" | "NO_RECOMENDADO";
export const VERDICT_LABEL: Record<ThesisVerdict, string> = {
  RECOMENDADO: "Recomendado",
  RECOMENDADO_CON_AJUSTES: "Recomendado con ajustes",
  REPLANTEAR: "Replantear",
  NO_RECOMENDADO: "No recomendado",
};

export interface ThesisReference {
  ref: string; // R1, R2…
  citation: string;
  source: "PUBMED" | "EUROPE_PMC";
  pmid?: string;
  doi?: string;
  url: string;
  year?: number;
  isReview: boolean;
}

export interface ThesisLiterature {
  query: string;
  /** Recuentos reales de PubMed (null si la búsqueda falló). */
  total: number | null;
  lastFiveYears: number | null;
  systematicReviews: number | null;
  references: ThesisReference[];
  errors: string[];
}

export interface ThesisResult {
  summary: string;
  pico: { population: string; intervention: string; comparison: string; outcome: string; reformulatedQuestion: string };
  finer: { key: FinerKey; score: number | null; rationale: string }[];
  novelty: { statement: string; relatedRefs: { ref: string; note: string }[] };
  feasibility: { aspect: string; status: Traffic; comment: string }[];
  methodology: {
    recommendedDesign: string;
    justification: string;
    variables: string[];
    biases: { bias: string; mitigation: string }[];
    analysis: string;
    sampleSizeNote: string;
  };
  pros: string[];
  cons: string[];
  redFlags: { issue: string; severity: "ALTA" | "MEDIA"; category: "ETICA" | "FACTIBILIDAD" | "METODOLOGIA" | "OTRO" }[];
  suggestions: string[];
  alternativeQuestions: string[];
  literature: ThesisLiterature;
  scoring: { overall: number | null; verdict: ThesisVerdict | null; verdictReason: string };
  generatedAt: string;
}

export interface ThesisRecord extends ThesisInput {
  id: string;
  userId: string;
  status: ThesisStatus;
  errorMessage: string | null;
  result: ThesisResult | null;
  overallScore: number | null;
  verdict: ThesisVerdict | null;
  modelProvider: string | null;
  modelName: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

export type ThesisSummary = Pick<ThesisRecord, "id" | "title" | "status" | "overallScore" | "verdict" | "createdAt">;
