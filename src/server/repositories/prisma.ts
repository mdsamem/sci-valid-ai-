import "server-only";
import type { ThesisRecord, ThesisResult, ThesisStatus, ThesisVerdict } from "@/types/thesis";
import type { ThesisProjectData } from "@/lib/thesis-writer";
import type { Prisma, PrismaClient } from "@prisma/client";
import { RELEVANCE_DIMENSIONS, STAT_LABEL } from "@/lib/format";
import type { SpecialtyReview } from "@/specialties/types";
import type { ConfidenceLevel, DimensionScores, StatisticalItemKey, StudyDesign } from "@/types/analysis";
import type { AnalysisSummary, ReferenceView, TrustView } from "@/types/view";
import { libraryOrderBy, libraryWhere } from "./library-where";
import type { DesignClassification, ExtractionSummary } from "@/types/extraction";
import { EMPTY_EVALUATION, type AnalysisRecord, type DraftOptions, type DraftStatus, type PaperWithFile, type Repositories, type StepRecord, type StoredEvaluation, type ThesisDraftRecord, type ThesisProjectRecord } from "./types";

// Implementación PostgreSQL. Cada consulta de usuario filtra por userId.

type AnalysisRow = Prisma.AnalysisGetPayload<object>;
type ThesisRow = Prisma.ThesisEvaluationGetPayload<object>;
type ProjectRow = Prisma.ThesisProjectGetPayload<object>;
type DraftRow = Prisma.ThesisDraftGetPayload<object>;
type LitSource = Prisma.LiteratureCacheCreateInput["source"];
type PaperRow = Prisma.PaperGetPayload<{ include: { file: true; specialty: { select: { slug: true } } } }>;

const toAnalysis = (a: AnalysisRow): AnalysisRecord => ({
  id: a.id,
  paperId: a.paperId,
  userId: a.userId,
  mode: a.mode,
  isSample: a.isSample,
  status: a.status,
  overallScore: a.overallScore,
  evidenceLevel: a.evidenceLevel,
  scores: {
    methodology: a.methodologyScore,
    statistics: a.statisticsScore,
    bias: a.biasScore,
    internalValidity: a.internalValidityScore,
    externalValidity: a.externalValidityScore,
    originality: a.originalityScore,
    clinicalRelevance: a.clinicalRelevanceScore,
    globalRelevance: a.globalRelevanceScore,
  },
  errorMessage: a.errorMessage,
  pipelineVersion: a.pipelineVersion,
  scoringVersion: a.scoringVersion,
  createdAt: a.createdAt,
  completedAt: a.completedAt,
  extractionSummary: (a.extractionSummary as ExtractionSummary | null) ?? null,
  designClassification: (a.designClassification as DesignClassification | null) ?? null,
});

const toPaper = (p: PaperRow): PaperWithFile => ({
  id: p.id,
  userId: p.userId,
  title: p.title,
  authors: p.authors,
  journal: p.journal,
  year: p.year,
  doi: p.doi,
  pmid: p.pmid,
  abstract: p.abstract,
  studyType: p.studyType,
  specialtySlug: p.specialty?.slug ?? null,
  file: p.file && {
    id: p.file.id,
    storageKey: p.file.storageKey,
    originalName: p.file.originalName,
    mimeType: p.file.mimeType,
    sizeBytes: p.file.sizeBytes,
    sha256: p.file.sha256,
    pageCount: p.file.pageCount,
  },
});

const toSteps = (rows: StepRecord[]): StepRecord[] =>
  rows.map(({ key, order, status, message, startedAt, finishedAt }) => ({ key, order, status, message, startedAt, finishedAt }));

const scoreColumns = (s: DimensionScores) => ({
  methodologyScore: s.methodology,
  statisticsScore: s.statistics,
  biasScore: s.bias,
  internalValidityScore: s.internalValidity,
  externalValidityScore: s.externalValidity,
  originalityScore: s.originality,
  clinicalRelevanceScore: s.clinicalRelevance,
  globalRelevanceScore: s.globalRelevance,
});

const paperInclude = { file: true, specialty: { select: { slug: true } } } as const;

const evaluationInclude = {
  findings: { orderBy: { id: "asc" } },
  claims: { orderBy: { order: "asc" } },
  statisticalItems: true,
  biasItems: { orderBy: { isStudySpecific: "asc" } },
  relevance: true,
  specialtyReview: true,
  references: true,
} as const;

type EvaluationRow = Prisma.AnalysisGetPayload<{ include: typeof evaluationInclude }>;

function toEvaluation(a: EvaluationRow): StoredEvaluation {
  const trust = (a.trustSummary as Omit<TrustView, "level"> | null) ?? EMPTY_EVALUATION.trust;
  const statOrder = Object.keys(STAT_LABEL);
  return {
    trust: { ...EMPTY_EVALUATION.trust, ...trust, level: (a.trustLevel as ConfidenceLevel | null) ?? null },
    findings: a.findings.map((f) => ({
      id: f.id, category: f.category ?? undefined, type: f.type, severity: f.severity, title: f.title, description: f.description,
      evidenceQuote: f.evidenceQuote ?? undefined, pageNumber: f.pageNumber ?? undefined, provenance: f.provenance,
    })),
    claims: a.claims.map((c) => ({
      id: c.id, claim: c.claimText, evidence: c.evidenceText, assessment: c.assessment, rationale: c.rationale ?? "", provenance: c.provenance,
    })),
    statistics: a.statisticalItems
      .map((i) => ({
        key: i.key as StatisticalItemKey, label: STAT_LABEL[i.key as StatisticalItemKey] ?? i.key, reported: i.reported,
        assessment: i.assessment, explanation: i.explanation, provenance: i.provenance,
      }))
      .sort((x, y) => statOrder.indexOf(x.key) - statOrder.indexOf(y.key)),
    bias: a.biasItems.map((b) => ({
      domain: b.domain, label: b.label, isStudySpecific: b.isStudySpecific, judgement: b.judgement, explanation: b.explanation, provenance: b.provenance,
    })),
    relevance: a.relevance && {
      globalImpactScore: a.relevance.globalImpactScore,
      dimensions: RELEVANCE_DIMENSIONS.map((d) => ({ key: d.key, label: d.label, score: a.relevance![d.column] })),
      narrative: a.relevance.narrative,
      provenance: a.relevance.provenance,
    },
    specialtyReview: a.specialtyReview && {
      specialtySlug: a.specialtyReview.specialtySlug,
      schemaVersion: a.specialtyReview.schemaVersion,
      provenance: a.specialtyReview.provenance,
      sections: (a.specialtyReview.data as unknown as SpecialtyReview["sections"]) ?? [],
    },
    references: a.references.map((r) => ({
      id: r.id, citation: r.citation, source: r.source, doi: r.doi ?? undefined, pmid: r.pmid ?? undefined, url: r.url ?? undefined,
      relation: (r.usage as ReferenceView["relation"]) ?? undefined, note: r.note ?? undefined,
    })),
  };
}

const summarySelect = {
  id: true, mode: true, isSample: true, status: true, createdAt: true, overallScore: true, evidenceLevel: true,
  methodologyScore: true, statisticsScore: true, biasScore: true, internalValidityScore: true, externalValidityScore: true,
  originalityScore: true, clinicalRelevanceScore: true, globalRelevanceScore: true,
  paper: { select: { title: true, studyType: true, specialty: { select: { slug: true, name: true } } } },
  _count: { select: { findings: { where: { type: "CRITICAL_CONCERN" } } } },
} as const;

type SummaryRow = Prisma.AnalysisGetPayload<{ select: typeof summarySelect }>;

const toSummary = (a: SummaryRow): AnalysisSummary => ({
  id: a.id,
  mode: a.mode,
  isSample: a.isSample,
  status: a.status,
  createdAt: a.createdAt.toISOString(),
  title: a.paper.title,
  studyDesign: a.paper.studyType,
  specialty: a.paper.specialty?.name ?? null,
  specialtySlug: a.paper.specialty?.slug ?? null,
  overallScore: a.overallScore,
  evidenceLevel: a.evidenceLevel,
  scores: {
    methodology: a.methodologyScore, statistics: a.statisticsScore, bias: a.biasScore, internalValidity: a.internalValidityScore,
    externalValidity: a.externalValidityScore, originality: a.originalityScore, clinicalRelevance: a.clinicalRelevanceScore,
    globalRelevance: a.globalRelevanceScore,
  },
  criticalConcerns: a._count.findings,
});

export function createPrismaRepositories(db: PrismaClient): Repositories {
  const toThesis = (r: ThesisRow): ThesisRecord => ({
    id: r.id, userId: r.userId, title: r.title, question: r.question, objective: r.objective, population: r.population, design: r.design,
    setting: r.setting, expectedSample: r.expectedSample, timeframe: r.timeframe, specialty: r.specialty, protocolText: r.protocolText,
    protocolFileName: r.protocolFileName, status: r.status as ThesisStatus, errorMessage: r.errorMessage,
    result: (r.result as unknown as ThesisResult | null) ?? null, overallScore: r.overallScore, verdict: (r.verdict as ThesisVerdict | null) ?? null,
    modelProvider: r.modelProvider, modelName: r.modelName, createdAt: r.createdAt, completedAt: r.completedAt,
  });

  const toProject = (r: ProjectRow): ThesisProjectRecord => ({
    id: r.id, userId: r.userId, title: r.title, evaluationId: r.evaluationId, data: r.data as unknown as ThesisProjectData,
    version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
  });
  const toDraft = (r: DraftRow): ThesisDraftRecord => ({
    id: r.id, projectId: r.projectId, userId: r.userId, sectionId: r.sectionId, options: r.options as unknown as DraftOptions,
    status: r.status as DraftStatus, text: r.text, notes: (r.notes as unknown as string[] | null) ?? null, errorMessage: r.errorMessage,
    createdAt: r.createdAt, completedAt: r.completedAt,
  });

  return {
    thesisProjects: {
      async create(userId, input) {
        const r = await db.thesisProject.create({
          data: { userId, title: input.title, evaluationId: input.evaluationId, data: input.data as unknown as Prisma.InputJsonValue },
          select: { id: true },
        });
        return { id: r.id };
      },
      async listForUser(userId) {
        const rows = await db.thesisProject.findMany({
          where: { userId },
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true, updatedAt: true, evaluationId: true, data: true },
        });
        return rows.map((r) => ({ ...r, data: r.data as unknown as ThesisProjectData }));
      },
      async findForUser(id, userId) {
        const r = await db.thesisProject.findFirst({ where: { id, userId } });
        return r ? toProject(r) : null;
      },
      async save(id, userId, input) {
        // UPDATE condicionado a la versión: evita pisar cambios de otra pestaña.
        const r = await db.thesisProject.updateMany({
          where: { id, userId, version: input.version },
          data: { title: input.title, data: input.data as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
        });
        if (r.count === 1) return { version: input.version + 1 };
        const exists = await db.thesisProject.findFirst({ where: { id, userId }, select: { id: true } });
        return exists ? "conflict" : null;
      },
      async delete(id, userId) {
        const r = await db.thesisProject.deleteMany({ where: { id, userId } });
        return r.count === 1;
      },
      async systemGet(id) {
        const r = await db.thesisProject.findUnique({ where: { id } });
        return r ? toProject(r) : null;
      },
    },
    thesisDrafts: {
      async create(input) {
        const r = await db.thesisDraft.create({
          data: { projectId: input.projectId, userId: input.userId, sectionId: input.sectionId, options: input.options as unknown as Prisma.InputJsonValue },
          select: { id: true },
        });
        return { id: r.id };
      },
      async findForUser(id, userId) {
        const r = await db.thesisDraft.findFirst({ where: { id, userId } });
        return r ? toDraft(r) : null;
      },
      async systemGet(id) {
        const r = await db.thesisDraft.findUnique({ where: { id } });
        return r ? toDraft(r) : null;
      },
      async systemSetStatus(id, status, extra) {
        await db.thesisDraft.update({
          where: { id },
          data: {
            status,
            ...(extra && "errorMessage" in extra ? { errorMessage: extra.errorMessage ?? null } : {}),
            ...(extra?.text !== undefined ? { text: extra.text } : {}),
            ...(extra?.notes !== undefined ? { notes: extra.notes as unknown as Prisma.InputJsonValue } : {}),
            ...(extra?.completedAt ? { completedAt: extra.completedAt } : {}),
          },
        });
      },
      async systemClaim(id, until, now) {
        const r = await db.thesisDraft.updateMany({
          where: { id, status: { not: "COMPLETED" }, OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
          data: { leaseUntil: until },
        });
        return r.count === 1;
      },
      async systemRelease(id) {
        await db.thesisDraft.updateMany({ where: { id }, data: { leaseUntil: null } });
      },
    },
    theses: {
      async create(userId, i, meta) {
        const r = await db.thesisEvaluation.create({
          data: {
            userId, title: i.title, question: i.question, objective: i.objective, population: i.population, design: i.design, setting: i.setting,
            expectedSample: i.expectedSample, timeframe: i.timeframe, specialty: i.specialty, protocolText: i.protocolText, protocolFileName: i.protocolFileName,
            modelProvider: meta.modelProvider, modelName: meta.modelName,
          },
          select: { id: true },
        });
        return { id: r.id };
      },
      async listForUser(userId) {
        const rows = await db.thesisEvaluation.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          select: { id: true, title: true, status: true, overallScore: true, verdict: true, createdAt: true },
        });
        return rows.map((r) => ({ ...r, status: r.status as ThesisStatus, verdict: (r.verdict as ThesisVerdict | null) ?? null }));
      },
      async findForUser(id, userId) {
        const r = await db.thesisEvaluation.findFirst({ where: { id, userId } });
        return r ? toThesis(r) : null;
      },
      async systemGet(id) {
        const r = await db.thesisEvaluation.findUnique({ where: { id } });
        return r ? toThesis(r) : null;
      },
      async systemSetStatus(id, status, extra) {
        await db.thesisEvaluation.update({
          where: { id },
          data: { status, ...(extra && "errorMessage" in extra ? { errorMessage: extra.errorMessage ?? null } : {}), ...(extra?.completedAt ? { completedAt: extra.completedAt } : {}) },
        });
      },
      async systemSaveResult(id, input) {
        await db.thesisEvaluation.update({
          where: { id },
          data: { result: input.result as unknown as Prisma.InputJsonValue, overallScore: input.overallScore, verdict: input.verdict },
        });
      },
      async systemClaim(id, until, now) {
        const r = await db.thesisEvaluation.updateMany({
          where: { id, status: { not: "COMPLETED" }, OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
          data: { leaseUntil: until },
        });
        return r.count === 1;
      },
      async systemRelease(id) {
        await db.thesisEvaluation.updateMany({ where: { id }, data: { leaseUntil: null } });
      },
    },
    rateLimits: {
      // INSERT … ON CONFLICT: incremento atómico aunque lleguen peticiones
      // simultáneas desde varias funciones. Si la ventana caducó, se reinicia.
      async increment(key, windowMs, now) {
        const resetAt = new Date(now.getTime() + windowMs);
        const rows = await db.$queryRaw<{ count: number; reset_at: Date }[]>`
          INSERT INTO rate_limit_buckets (key, count, reset_at)
          VALUES (${key}, 1, ${resetAt})
          ON CONFLICT (key) DO UPDATE SET
            count    = CASE WHEN rate_limit_buckets.reset_at <= ${now} THEN 1 ELSE rate_limit_buckets.count + 1 END,
            reset_at = CASE WHEN rate_limit_buckets.reset_at <= ${now} THEN ${resetAt} ELSE rate_limit_buckets.reset_at END
          RETURNING count, reset_at`;
        // Limpieza oportunista de ventanas caducadas (~1 de cada 100 llamadas).
        if (Math.random() < 0.01) await db.$executeRaw`DELETE FROM rate_limit_buckets WHERE reset_at < ${now}`;
        return { count: Number(rows[0]!.count), resetAt: new Date(rows[0]!.reset_at) };
      },
      async delete(key) {
        await db.$executeRaw`DELETE FROM rate_limit_buckets WHERE key = ${key}`;
      },
    },
    literatureCache: {
      async get(source, queryKey, now) {
        const row = await db.literatureCache.findUnique({ where: { source_queryKey: { source: source as LitSource, queryKey } } });
        return row && row.expiresAt > now ? row.payload : null;
      },
      async set(source, queryKey, payload, expiresAt) {
        const data = { payload: payload as Prisma.InputJsonValue, expiresAt, fetchedAt: new Date() };
        await db.literatureCache.upsert({
          where: { source_queryKey: { source: source as LitSource, queryKey } },
          update: data,
          create: { source: source as LitSource, queryKey, ...data },
        });
      },
    },
    users: {
      findByEmail: (email) => db.user.findUnique({ where: { email } }),
      findById: (id) => db.user.findUnique({ where: { id } }),
      create: ({ name, email, institution, passwordHash }) => db.user.create({ data: { name, email, institution, passwordHash } }),
    },
    sessions: {
      create: (input) => db.session.create({ data: input }),
      findByTokenHash: (tokenHash) => db.session.findUnique({ where: { tokenHash } }),
      async updateExpiry(id, expiresAt) {
        await db.session.update({ where: { id }, data: { expiresAt } });
      },
      async delete(id) {
        await db.session.deleteMany({ where: { id } });
      },
      async deleteExpired(now) {
        return (await db.session.deleteMany({ where: { expiresAt: { lte: now } } })).count;
      },
    },
    analyses: {
      async createFromUpload(input) {
        return db.$transaction(async (tx) => {
          const paper = await tx.paper.create({
            data: {
              userId: input.userId,
              title: input.paper.title,
              doi: input.paper.doi,
              pmid: input.paper.pmid,
              studyType: input.paper.studyType,
              metadataProvenance: input.paper.metadataProvenance,
              file: { create: input.file },
            },
          });
          const analysis = await tx.analysis.create({
            data: {
              paperId: paper.id,
              userId: input.userId,
              mode: input.mode,
              modelProvider: input.modelProvider ?? null,
              modelName: input.modelName ?? null,
              pipelineVersion: input.pipelineVersion,
              scoringVersion: input.scoringVersion,
              steps: { create: input.steps.map((s) => ({ key: s.key, order: s.order })) },
            },
          });
          return { paperId: paper.id, analysisId: analysis.id };
        });
      },
      async findStatus(id, userId) {
        const a = await db.analysis.findFirst({ where: { id, userId }, include: { steps: { orderBy: { order: "asc" } } } });
        return a && { analysis: toAnalysis(a), steps: toSteps(a.steps) };
      },
      async findWithPaper(id, userId) {
        const a = await db.analysis.findFirst({ where: { id, userId }, include: { paper: { include: paperInclude }, ...evaluationInclude } });
        return a && { analysis: toAnalysis(a), paper: toPaper(a.paper), evaluation: toEvaluation(a) };
      },
      async listSummaries(userId, query, limit) {
        const rows = await db.analysis.findMany({
          where: libraryWhere(userId, query),
          orderBy: libraryOrderBy(query.sort),
          take: limit,
          select: summarySelect,
        });
        return rows.map(toSummary);
      },
      async stats(userId) {
        const [total, completed, agg, highEvidence, withCriticalAlerts] = await Promise.all([
          db.analysis.count({ where: { userId } }),
          db.analysis.count({ where: { userId, status: "COMPLETED" } }),
          db.analysis.aggregate({ where: { userId, status: "COMPLETED", overallScore: { not: null } }, _avg: { overallScore: true } }),
          db.analysis.count({ where: { userId, status: "COMPLETED", overallScore: { gte: 80 } } }),
          db.analysis.count({ where: { userId, findings: { some: { type: "CRITICAL_CONCERN" } } } }),
        ]);
        const avg = agg._avg.overallScore;
        return { total, completed, averageScore: avg == null ? null : Math.round(avg), highEvidence, withCriticalAlerts };
      },
      async facets(userId) {
        const [specialties, designs] = await Promise.all([
          db.specialty.findMany({ where: { papers: { some: { userId } } }, select: { slug: true, name: true }, orderBy: { name: "asc" } }),
          db.paper.findMany({ where: { userId }, distinct: ["studyType"], select: { studyType: true } }),
        ]);
        return { specialties, designs: designs.map((d) => d.studyType as StudyDesign).sort() };
      },
      async findPaperBySha(userId, sha256) {
        const p = await db.paper.findFirst({
          where: { userId, file: { sha256 } },
          select: { id: true, analyses: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true } } },
        });
        return p && { paperId: p.id, analysisId: p.analyses[0]?.id ?? null };
      },
      async systemGet(id) {
        const a = await db.analysis.findUnique({
          where: { id },
          include: { steps: { orderBy: { order: "asc" } }, paper: { include: paperInclude } },
        });
        return a && { analysis: toAnalysis(a), steps: toSteps(a.steps), paper: toPaper(a.paper) };
      },
      async systemClaim(id, until, now) {
        // Un único UPDATE condicional: atómico en PostgreSQL sin bloqueos explícitos.
        const r = await db.analysis.updateMany({
          where: {
            id,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
            OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
          },
          data: { leaseUntil: until },
        });
        return r.count === 1;
      },
      async systemRelease(id) {
        await db.analysis.updateMany({ where: { id }, data: { leaseUntil: null } });
      },
      async systemSetStatus(id, status, extra) {
        await db.analysis.update({ where: { id }, data: { status, ...extra } });
      },
      async systemSetStep(id, key, patch) {
        await db.analysisStep.update({ where: { analysisId_key: { analysisId: id, key } }, data: patch });
      },
      async systemSaveExtraction(id, input) {
        await db.$transaction(async (tx) => {
          const a = await tx.analysis.update({
            where: { id },
            data: { extractionSummary: input.summary as unknown as Prisma.InputJsonValue },
            select: { paperId: true },
          });
          await tx.paper.update({
            where: { id: a.paperId },
            data: {
              title: input.paper.title,
              authors: input.paper.authors,
              journal: input.paper.journal,
              year: input.paper.year,
              doi: input.paper.doi,
              pmid: input.paper.pmid,
              abstract: input.paper.abstract,
              metadataProvenance: input.summary.verifiedBy?.length ? "EXTERNAL_API" : "PDF_TEXT",
            },
          });
          await tx.paperFile.update({ where: { paperId: a.paperId }, data: { extractedText: input.extractedText } });
        });
      },
      async systemGetEvaluation(id) {
        const a = await db.analysis.findUnique({ where: { id }, include: evaluationInclude });
        return a ? toEvaluation(a) : EMPTY_EVALUATION;
      },
      async systemSaveEvaluation(id, ev) {
        const { level, ...trust } = ev.trust;
        await db.$transaction(async (tx) => {
          await Promise.all([
            tx.finding.deleteMany({ where: { analysisId: id } }),
            tx.claim.deleteMany({ where: { analysisId: id } }),
            tx.statisticalItem.deleteMany({ where: { analysisId: id } }),
            tx.biasAssessment.deleteMany({ where: { analysisId: id } }),
            tx.relevanceAssessment.deleteMany({ where: { analysisId: id } }),
            tx.specialtyReview.deleteMany({ where: { analysisId: id } }),
            tx.reference.deleteMany({ where: { analysisId: id } }),
          ]);
          await tx.analysis.update({ where: { id }, data: { trustLevel: level, trustSummary: trust as Prisma.InputJsonValue } });
          await tx.finding.createMany({
            data: ev.findings.map((f) => ({
              analysisId: id, category: f.category ?? null, type: f.type, severity: f.severity, title: f.title, description: f.description,
              evidenceQuote: f.evidenceQuote ?? null, pageNumber: f.pageNumber ?? null, provenance: f.provenance,
            })),
          });
          await tx.claim.createMany({
            data: ev.claims.map((c, i) => ({
              analysisId: id, order: i + 1, claimText: c.claim, evidenceText: c.evidence, assessment: c.assessment, rationale: c.rationale, provenance: c.provenance,
            })),
          });
          await tx.statisticalItem.createMany({
            data: ev.statistics.map((i) => ({ analysisId: id, key: i.key, reported: i.reported, assessment: i.assessment, explanation: i.explanation, provenance: i.provenance })),
          });
          await tx.biasAssessment.createMany({
            data: ev.bias.map((b) => ({
              analysisId: id, domain: b.domain, label: b.label, isStudySpecific: b.isStudySpecific, judgement: b.judgement, explanation: b.explanation, provenance: b.provenance,
            })),
          });
          if (ev.relevance) {
            const cols = Object.fromEntries(RELEVANCE_DIMENSIONS.map((d) => [d.column, ev.relevance!.dimensions.find((x) => x.key === d.key)?.score ?? null]));
            await tx.relevanceAssessment.create({
              data: { analysisId: id, globalImpactScore: ev.relevance.globalImpactScore, narrative: ev.relevance.narrative, provenance: ev.relevance.provenance, ...cols },
            });
          }
          if (ev.specialtyReview) {
            await tx.specialtyReview.create({
              data: {
                analysisId: id, specialtySlug: ev.specialtyReview.specialtySlug, schemaVersion: ev.specialtyReview.schemaVersion,
                provenance: ev.specialtyReview.provenance, data: ev.specialtyReview.sections as unknown as Prisma.InputJsonValue,
              },
            });
          }
          // Solo referencias con identificador verificable (principio 4 de la arquitectura).
          await tx.reference.createMany({
            data: ev.references
              .filter((r) => r.doi || r.pmid || r.url)
              .map((r) => ({
                analysisId: id, citation: r.citation, source: r.source as Prisma.ReferenceCreateManyInput["source"],
                doi: r.doi ?? null, pmid: r.pmid ?? null, url: r.url ?? null, usage: r.relation ?? null, note: r.note ?? null,
              })),
          });
        });
      },
      async systemSaveClassification(id, input) {
        const { classification: c, specialtyName } = input;
        await db.$transaction(async (tx) => {
          const specialty =
            c.specialtySlug && specialtyName
              ? await tx.specialty.upsert({ where: { slug: c.specialtySlug }, update: {}, create: { slug: c.specialtySlug, name: specialtyName } })
              : null;
          const a = await tx.analysis.update({
            where: { id },
            data: { designClassification: c as unknown as Prisma.InputJsonValue },
            select: { paperId: true },
          });
          await tx.paper.update({ where: { id: a.paperId }, data: { studyType: c.design, specialtyId: specialty?.id ?? null } });
        });
      },
      async systemSaveScores(id, input) {
        await db.analysis.update({
          where: { id },
          data: { ...scoreColumns(input.scores), overallScore: input.overallScore, evidenceLevel: input.evidenceLevel },
        });
      },
    },
  };
}
