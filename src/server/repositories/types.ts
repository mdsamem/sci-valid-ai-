// Contratos de persistencia. Los servicios dependen de estas interfaces,
// no de Prisma: así se prueban con la implementación en memoria y el
// aislamiento por usuario queda explícito en cada firma.
//
// REGLA: todo método que lee datos de un usuario recibe `userId` y filtra
// por él. Los métodos "system*" son solo para el pipeline (sin usuario).

import type { DesignClassification, ExtractionSummary } from "@/types/extraction";
import type { LibraryQuery } from "@/lib/library";
import type { AnalysisSummary, BiasItemView, ClaimView, FindingView, ReferenceView, RelevanceView, StatItemView, TrustView } from "@/types/view";
import type { SpecialtyReview } from "@/specialties/types";
import type {
  AnalysisMode,
  AnalysisStatus,
  DataProvenance,
  DimensionScores,
  StepKey,
  StepStatus,
  StudyDesign,
} from "@/types/analysis";

export interface UserRecord {
  id: string;
  name: string | null;
  email: string;
  passwordHash: string | null;
  institution: string | null;
  role: "USER" | "ADMIN";
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  userAgent: string | null;
}

export interface NewPaper {
  title: string | null;
  doi: string | null;
  pmid: string | null;
  studyType: StudyDesign;
  metadataProvenance: DataProvenance;
}

export interface NewPaperFile {
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number | null;
}

export interface StepRecord {
  key: StepKey;
  order: number;
  status: StepStatus;
  message: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface AnalysisRecord {
  id: string;
  paperId: string;
  userId: string;
  mode: AnalysisMode;
  isSample: boolean;
  status: AnalysisStatus;
  overallScore: number | null;
  evidenceLevel: string | null;
  scores: DimensionScores;
  errorMessage: string | null;
  pipelineVersion: string;
  scoringVersion: string;
  createdAt: Date;
  completedAt: Date | null;
  extractionSummary: ExtractionSummary | null;
  designClassification: DesignClassification | null;
}

export interface PaperWithFile {
  id: string;
  userId: string;
  title: string | null;
  authors: string[];
  journal: string | null;
  year: number | null;
  doi: string | null;
  pmid: string | null;
  abstract: string | null;
  studyType: StudyDesign;
  specialtySlug: string | null;
  file: (NewPaperFile & { id: string }) | null;
}

export interface ExtractionUpdate {
  paper: { title: string | null; authors: string[]; journal: string | null; year: number | null; doi: string | null; pmid: string | null; abstract: string | null };
  extractedText: string;
  summary: ExtractionSummary;
}

/** Resultado evaluativo completo de un análisis, en la forma que usa la vista. */
export interface StoredEvaluation {
  trust: TrustView;
  findings: FindingView[];
  claims: ClaimView[];
  statistics: StatItemView[];
  bias: BiasItemView[];
  relevance: RelevanceView | null;
  specialtyReview: SpecialtyReview | null;
  references: ReferenceView[];
}

export const EMPTY_EVALUATION: StoredEvaluation = {
  trust: { level: null, mainStrength: null, mainLimitation: null, mainBiasRisk: null, conclusionsJustified: null, conclusionsNote: null },
  findings: [],
  claims: [],
  statistics: [],
  bias: [],
  relevance: null,
  specialtyReview: null,
  references: [],
};

export interface DashboardStats {
  total: number;
  completed: number;
  averageScore: number | null;
  highEvidence: number;
  withCriticalAlerts: number;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(input: { name: string; email: string; passwordHash: string; institution: string | null }): Promise<UserRecord>;
}

export interface SessionRepository {
  create(input: Omit<SessionRecord, "id" | "createdAt">): Promise<SessionRecord>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  updateExpiry(id: string, expiresAt: Date): Promise<void>;
  delete(id: string): Promise<void>;
  deleteExpired(now: Date): Promise<number>;
}

export interface AnalysisRepository {
  /** Crea artículo + archivo + análisis + pasos en una sola transacción. */
  createFromUpload(input: {
    userId: string;
    paper: NewPaper;
    file: NewPaperFile;
    mode: AnalysisMode;
    pipelineVersion: string;
    scoringVersion: string;
    modelProvider?: string | null;
    modelName?: string | null;
    steps: { key: StepKey; order: number }[];
  }): Promise<{ paperId: string; analysisId: string }>;

  findStatus(id: string, userId: string): Promise<{ analysis: AnalysisRecord; steps: StepRecord[] } | null>;
  findWithPaper(id: string, userId: string): Promise<{ analysis: AnalysisRecord; paper: PaperWithFile; evaluation: StoredEvaluation } | null>;
  /** Biblioteca: filtros y orden aplicados en la base de datos. */
  listSummaries(userId: string, query: LibraryQuery, limit?: number): Promise<AnalysisSummary[]>;
  stats(userId: string): Promise<DashboardStats>;
  /** Valores distintos presentes en la biblioteca del usuario (para los filtros). */
  facets(userId: string): Promise<{ specialties: { slug: string; name: string }[]; designs: StudyDesign[] }>;
  /** El mismo archivo (sha256) ya subido por este usuario. */
  findPaperBySha(userId: string, sha256: string): Promise<{ paperId: string; analysisId: string | null } | null>;

  // ── Uso exclusivo del pipeline ──
  systemGet(id: string): Promise<{ analysis: AnalysisRecord; steps: StepRecord[]; paper: PaperWithFile } | null>;
  /**
   * Reserva el análisis para un ejecutor hasta `until`. Atómico: devuelve
   * false si otro ejecutor tiene una reserva vigente o si ya terminó.
   * Evita dos ejecuciones simultáneas (reintentos de Netlify, doble envío).
   */
  systemClaim(id: string, until: Date, now: Date): Promise<boolean>;
  systemRelease(id: string): Promise<void>;
  systemSetStatus(id: string, status: AnalysisStatus, extra?: { errorMessage?: string | null; startedAt?: Date; completedAt?: Date }): Promise<void>;
  systemSetStep(id: string, key: StepKey, patch: Partial<Pick<StepRecord, "status" | "message" | "startedAt" | "finishedAt">>): Promise<void>;
  systemSaveScores(id: string, input: { scores: DimensionScores; overallScore: number | null; evidenceLevel: string | null }): Promise<void>;
  /** Guarda metadatos extraídos en el artículo, el texto en el archivo y el resumen en el análisis. */
  systemSaveExtraction(id: string, input: ExtractionUpdate): Promise<void>;
  systemGetEvaluation(id: string): Promise<StoredEvaluation>;
  /** Reemplaza el resultado evaluativo completo (idempotente: borra y vuelve a crear). */
  systemSaveEvaluation(id: string, evaluation: StoredEvaluation): Promise<void>;
  /** Guarda diseño y especialidad (crea la especialidad del catálogo si no existe). */
  systemSaveClassification(id: string, input: { classification: DesignClassification; specialtyName: string | null }): Promise<void>;

}

/** Caché de respuestas de APIs científicas (respeta sus límites y deja constancia de lo recuperado). */
export interface LiteratureCacheRepository {
  get(source: string, key: string, now: Date): Promise<unknown | null>;
  set(source: string, key: string, payload: unknown, expiresAt: Date): Promise<void>;
}

export type { RateLimitStore } from "@/server/auth/rate-limit";
import type { RateLimitStore } from "@/server/auth/rate-limit";

import type { ThesisInput, ThesisRecord, ThesisResult, ThesisStatus, ThesisSummary, ThesisVerdict } from "@/types/thesis";

export interface ThesisRepository {
  create(userId: string, input: ThesisInput, meta: { modelProvider: string | null; modelName: string | null }): Promise<{ id: string }>;
  listForUser(userId: string): Promise<ThesisSummary[]>;
  /** null también si pertenece a otro usuario (no se revela su existencia). */
  findForUser(id: string, userId: string): Promise<ThesisRecord | null>;
  systemGet(id: string): Promise<ThesisRecord | null>;
  systemSetStatus(id: string, status: ThesisStatus, extra?: { errorMessage?: string | null; completedAt?: Date }): Promise<void>;
  systemSaveResult(id: string, input: { result: ThesisResult; overallScore: number | null; verdict: ThesisVerdict | null }): Promise<void>;
  systemClaim(id: string, until: Date, now: Date): Promise<boolean>;
  systemRelease(id: string): Promise<void>;
}

import type { ThesisProjectData } from "@/lib/thesis-writer";

export interface ThesisProjectSummary { id: string; title: string; updatedAt: Date; evaluationId: string | null; data: ThesisProjectData }
export interface ThesisProjectRecord extends ThesisProjectSummary { userId: string; version: number; createdAt: Date }
export type DraftStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
export interface DraftOptions { length: "breve" | "media" | "extensa"; tone: "formal" | "tecnico" | "descriptivo"; points: string }
export interface ThesisDraftRecord {
  id: string; projectId: string; userId: string; sectionId: string; options: DraftOptions; status: DraftStatus;
  text: string | null; notes: string[] | null; errorMessage: string | null; createdAt: Date; completedAt: Date | null;
}

export interface ThesisProjectRepository {
  create(userId: string, input: { title: string; data: ThesisProjectData; evaluationId: string | null }): Promise<{ id: string }>;
  listForUser(userId: string): Promise<ThesisProjectSummary[]>;
  findForUser(id: string, userId: string): Promise<ThesisProjectRecord | null>;
  /** Guardado con control de versión: si la versión no coincide, devuelve "conflict". */
  save(id: string, userId: string, input: { title: string; data: ThesisProjectData; version: number }): Promise<{ version: number } | "conflict" | null>;
  delete(id: string, userId: string): Promise<boolean>;
  systemGet(id: string): Promise<ThesisProjectRecord | null>;
}

export interface ThesisDraftRepository {
  create(input: { projectId: string; userId: string; sectionId: string; options: DraftOptions }): Promise<{ id: string }>;
  findForUser(id: string, userId: string): Promise<ThesisDraftRecord | null>;
  systemGet(id: string): Promise<ThesisDraftRecord | null>;
  systemSetStatus(id: string, status: DraftStatus, extra?: { errorMessage?: string | null; text?: string; notes?: string[]; completedAt?: Date }): Promise<void>;
  systemClaim(id: string, until: Date, now: Date): Promise<boolean>;
  systemRelease(id: string): Promise<void>;
}

export interface Repositories {
  users: UserRepository;
  sessions: SessionRepository;
  analyses: AnalysisRepository;
  literatureCache: LiteratureCacheRepository;
  /** Contadores de rate limit compartidos entre instancias (serverless). */
  rateLimits: RateLimitStore;
  theses: ThesisRepository;
  thesisProjects: ThesisProjectRepository;
  thesisDrafts: ThesisDraftRepository;
}
