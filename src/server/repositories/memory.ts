// Implementación en memoria. Solo para pruebas y desarrollo sin base de datos.
import { randomUUID } from "node:crypto";
import { filterLibrary } from "@/lib/library";
import { createMemoryRateLimitStore } from "@/server/auth/rate-limit";
import type { ThesisRecord } from "@/types/thesis";
import type { ThesisDraftRecord, ThesisProjectRecord } from "./types";
import { getSpecialty } from "@/specialties/registry";
import type { DimensionScores, StudyDesign } from "@/types/analysis";
import type { AnalysisSummary } from "@/types/view";
import { EMPTY_EVALUATION, type AnalysisRecord, type PaperWithFile, type Repositories, type SessionRecord, type StepRecord, type StoredEvaluation, type UserRecord } from "./types";

const EMPTY: DimensionScores = {
  methodology: null, statistics: null, bias: null, internalValidity: null,
  externalValidity: null, originality: null, clinicalRelevance: null, globalRelevance: null,
};

export function createMemoryRepositories(): Repositories {
  const users = new Map<string, UserRecord>();
  const sessions = new Map<string, SessionRecord>();
  const analyses = new Map<string, AnalysisRecord>();
  const steps = new Map<string, StepRecord[]>();
  const papers = new Map<string, PaperWithFile & { sha256: string; extractedText?: string }>();
  const evaluations = new Map<string, StoredEvaluation>();

  const summary = (a: AnalysisRecord): AnalysisSummary => {
    const p = papers.get(a.paperId)!;
    const ev = evaluations.get(a.id) ?? EMPTY_EVALUATION;
    return {
      id: a.id, mode: a.mode, isSample: a.isSample, status: a.status, createdAt: a.createdAt.toISOString(),
      title: p.title, studyDesign: p.studyType,
      specialty: p.specialtySlug ? getSpecialty(p.specialtySlug)?.name ?? p.specialtySlug : null, specialtySlug: p.specialtySlug,
      overallScore: a.overallScore, evidenceLevel: a.evidenceLevel, scores: { ...a.scores },
      criticalConcerns: ev.findings.filter((f) => f.type === "CRITICAL_CONCERN").length,
    };
  };
  const litCache = new Map<string, { payload: unknown; expiresAt: Date }>();
  const ofUser = (userId: string) => [...analyses.values()].filter((a) => a.userId === userId);

  const clone = <T>(v: T): T => structuredClone(v);
  const leases = new Map<string, number>();
  const theses = new Map<string, ThesisRecord & { leaseUntil?: number }>();
  const pickThesis = (t: ThesisRecord & { leaseUntil?: number }): ThesisRecord => {
    const { leaseUntil: _l, ...rest } = t;
    return clone(rest);
  };

  const projects = new Map<string, ThesisProjectRecord>();
  const drafts = new Map<string, ThesisDraftRecord & { leaseUntil?: number }>();
  const pickDraft = (d: ThesisDraftRecord & { leaseUntil?: number }): ThesisDraftRecord => {
    const { leaseUntil: _l, ...rest } = d;
    return clone(rest);
  };

  return {
    rateLimits: createMemoryRateLimitStore(),
    thesisProjects: {
      async create(userId, input) {
        const id = randomUUID();
        const now = new Date();
        projects.set(id, { id, userId, title: input.title, data: clone(input.data), evaluationId: input.evaluationId, version: 1, createdAt: now, updatedAt: now });
        return { id };
      },
      async listForUser(userId) {
        return [...projects.values()]
          .filter((p) => p.userId === userId)
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((p) => ({ id: p.id, title: p.title, updatedAt: p.updatedAt, evaluationId: p.evaluationId, data: clone(p.data) }));
      },
      async findForUser(id, userId) {
        const p = projects.get(id);
        return p && p.userId === userId ? clone(p) : null;
      },
      async save(id, userId, input) {
        const p = projects.get(id);
        if (!p || p.userId !== userId) return null;
        if (p.version !== input.version) return "conflict";
        p.title = input.title;
        p.data = clone(input.data);
        p.version += 1;
        p.updatedAt = new Date();
        return { version: p.version };
      },
      async delete(id, userId) {
        const p = projects.get(id);
        if (!p || p.userId !== userId) return false;
        projects.delete(id);
        for (const [k, d] of drafts) if (d.projectId === id) drafts.delete(k);
        return true;
      },
      async systemGet(id) {
        const p = projects.get(id);
        return p ? clone(p) : null;
      },
    },
    thesisDrafts: {
      async create(input) {
        const id = randomUUID();
        drafts.set(id, { id, ...clone(input), status: "QUEUED", text: null, notes: null, errorMessage: null, createdAt: new Date(), completedAt: null });
        return { id };
      },
      async findForUser(id, userId) {
        const d = drafts.get(id);
        return d && d.userId === userId ? pickDraft(d) : null;
      },
      async systemGet(id) {
        const d = drafts.get(id);
        return d ? pickDraft(d) : null;
      },
      async systemSetStatus(id, status, extra) {
        const d = drafts.get(id);
        if (!d) return;
        d.status = status;
        if (extra && "errorMessage" in extra) d.errorMessage = extra.errorMessage ?? null;
        if (extra?.text !== undefined) d.text = extra.text;
        if (extra?.notes !== undefined) d.notes = [...extra.notes];
        if (extra?.completedAt) d.completedAt = extra.completedAt;
      },
      async systemClaim(id, until, now) {
        const d = drafts.get(id);
        if (!d || d.status === "COMPLETED") return false;
        if ((d.leaseUntil ?? 0) > now.getTime()) return false;
        d.leaseUntil = until.getTime();
        return true;
      },
      async systemRelease(id) {
        const d = drafts.get(id);
        if (d) d.leaseUntil = undefined;
      },
    },
    theses: {
      async create(userId, input, meta) {
        const id = randomUUID();
        const i = input;
        theses.set(id, {
          id, userId, status: "QUEUED", errorMessage: null, result: null, overallScore: null, verdict: null,
          modelProvider: meta.modelProvider, modelName: meta.modelName, createdAt: new Date(), completedAt: null,
          title: i.title, question: i.question, objective: i.objective, population: i.population, design: i.design, setting: i.setting,
          expectedSample: i.expectedSample, timeframe: i.timeframe, specialty: i.specialty, protocolText: i.protocolText, protocolFileName: i.protocolFileName,
        });
        return { id };
      },
      async listForUser(userId) {
        return [...theses.values()]
          .filter((t) => t.userId === userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((t) => ({ id: t.id, title: t.title, status: t.status, overallScore: t.overallScore, verdict: t.verdict, createdAt: t.createdAt }));
      },
      async findForUser(id, userId) {
        const t = theses.get(id);
        return t && t.userId === userId ? pickThesis(t) : null;
      },
      async systemGet(id) {
        const t = theses.get(id);
        return t ? pickThesis(t) : null;
      },
      async systemSetStatus(id, status, extra) {
        const t = theses.get(id);
        if (!t) return;
        t.status = status;
        if (extra && "errorMessage" in extra) t.errorMessage = extra.errorMessage ?? null;
        if (extra?.completedAt) t.completedAt = extra.completedAt;
      },
      async systemSaveResult(id, input) {
        const t = theses.get(id);
        if (!t) return;
        t.result = clone(input.result);
        t.overallScore = input.overallScore;
        t.verdict = input.verdict;
      },
      async systemClaim(id, until, now) {
        const t = theses.get(id);
        if (!t || t.status === "COMPLETED") return false;
        if ((t.leaseUntil ?? 0) > now.getTime()) return false;
        t.leaseUntil = until.getTime();
        return true;
      },
      async systemRelease(id) {
        const t = theses.get(id);
        if (t) t.leaseUntil = undefined;
      },
    },
    literatureCache: {
      async get(source, key, now) {
        const hit = litCache.get(`${source}|${key}`);
        return hit && hit.expiresAt > now ? clone(hit.payload) : null;
      },
      async set(source, key, payload, expiresAt) {
        litCache.set(`${source}|${key}`, { payload: clone(payload), expiresAt });
      },
    },
    users: {
      async findByEmail(email) {
        return clone([...users.values()].find((u) => u.email === email) ?? null);
      },
      async findById(id) {
        return clone(users.get(id) ?? null);
      },
      async create(input) {
        if ([...users.values()].some((u) => u.email === input.email)) throw Object.assign(new Error("unique"), { code: "P2002" });
        const { name, email, institution, passwordHash } = input;
        const u: UserRecord = { id: randomUUID(), role: "USER", createdAt: new Date(), name, email, institution, passwordHash };
        users.set(u.id, u);
        return clone(u);
      },
    },
    sessions: {
      async create(input) {
        const s: SessionRecord = { id: randomUUID(), createdAt: new Date(), ...input };
        sessions.set(s.id, s);
        return clone(s);
      },
      async findByTokenHash(h) {
        return clone([...sessions.values()].find((s) => s.tokenHash === h) ?? null);
      },
      async updateExpiry(id, expiresAt) {
        const s = sessions.get(id);
        if (s) s.expiresAt = expiresAt;
      },
      async delete(id) {
        sessions.delete(id);
      },
      async deleteExpired(now) {
        let n = 0;
        for (const [id, s] of sessions) if (s.expiresAt <= now) (sessions.delete(id), n++);
        return n;
      },
    },
    analyses: {
      async createFromUpload(input) {
        const paperId = randomUUID();
        const analysisId = randomUUID();
        papers.set(paperId, {
          id: paperId, userId: input.userId, title: input.paper.title, authors: [], journal: null, year: null,
          doi: input.paper.doi, pmid: input.paper.pmid, abstract: null, studyType: input.paper.studyType, specialtySlug: null,
          file: { id: randomUUID(), ...input.file }, sha256: input.file.sha256,
        });
        analyses.set(analysisId, {
          id: analysisId, paperId, userId: input.userId, mode: input.mode, isSample: false, status: "QUEUED",
          overallScore: null, evidenceLevel: null, scores: { ...EMPTY }, errorMessage: null,
          pipelineVersion: input.pipelineVersion, scoringVersion: input.scoringVersion, createdAt: new Date(), completedAt: null,
          extractionSummary: null, designClassification: null,
        });
        steps.set(analysisId, input.steps.map((s) => ({ ...s, status: "PENDING", message: null, startedAt: null, finishedAt: null })));
        return { paperId, analysisId };
      },
      async findStatus(id, userId) {
        const a = analyses.get(id);
        if (!a || a.userId !== userId) return null;
        return clone({ analysis: a, steps: steps.get(id) ?? [] });
      },
      async findWithPaper(id, userId) {
        const a = analyses.get(id);
        if (!a || a.userId !== userId) return null;
        const { sha256: _s, extractedText: _t, ...paper } = papers.get(a.paperId)!;
        return clone({ analysis: a, paper, evaluation: evaluations.get(id) ?? EMPTY_EVALUATION });
      },
      async listSummaries(userId, query, limit) {
        const out = filterLibrary(ofUser(userId).map(summary), query);
        return clone(limit ? out.slice(0, limit) : out);
      },
      async stats(userId) {
        const all = ofUser(userId).map(summary);
        const scored = all.filter((a) => a.status === "COMPLETED" && a.overallScore != null);
        return {
          total: all.length,
          completed: all.filter((a) => a.status === "COMPLETED").length,
          averageScore: scored.length ? Math.round(scored.reduce((s, a) => s + a.overallScore!, 0) / scored.length) : null,
          highEvidence: scored.filter((a) => a.overallScore! >= 80).length,
          withCriticalAlerts: all.filter((a) => a.criticalConcerns > 0).length,
        };
      },
      async facets(userId) {
        const all = ofUser(userId).map(summary);
        const specialties = new Map(all.filter((a) => a.specialtySlug).map((a) => [a.specialtySlug!, a.specialty!]));
        return {
          specialties: [...specialties].map(([slug, name]) => ({ slug, name })),
          designs: [...new Set(all.map((a) => a.studyDesign))].sort() as StudyDesign[],
        };
      },
      async findPaperBySha(userId, sha256) {
        const p = [...papers.values()].find((x) => x.userId === userId && x.sha256 === sha256);
        if (!p) return null;
        const a = [...analyses.values()].filter((x) => x.paperId === p.id).sort((x, y) => +y.createdAt - +x.createdAt)[0];
        return { paperId: p.id, analysisId: a?.id ?? null };
      },
      async systemGet(id) {
        const a = analyses.get(id);
        if (!a) return null;
        const { sha256: _s, extractedText: _t, ...paper } = papers.get(a.paperId)!;
        return clone({ analysis: a, steps: steps.get(id) ?? [], paper });
      },
      async systemClaim(id, until, now) {
        const a = analyses.get(id);
        if (!a || a.status === "COMPLETED" || a.status === "CANCELLED") return false;
        if ((leases.get(id) ?? 0) > now.getTime()) return false;
        leases.set(id, until.getTime());
        return true;
      },
      async systemRelease(id) {
        leases.delete(id);
      },
      async systemSetStatus(id, status, extra) {
        const a = analyses.get(id);
        if (!a) return;
        a.status = status;
        if (extra?.errorMessage !== undefined) a.errorMessage = extra.errorMessage;
        if (extra?.completedAt) a.completedAt = extra.completedAt;
      },
      async systemSetStep(id, key, patch) {
        const s = steps.get(id)?.find((x) => x.key === key);
        if (s) Object.assign(s, patch);
      },
      async systemSaveExtraction(id, input) {
        const a = analyses.get(id);
        if (!a) return;
        const p = papers.get(a.paperId)!;
        Object.assign(p, { ...input.paper, extractedText: input.extractedText });
        a.extractionSummary = structuredClone(input.summary);
      },
      async systemGetEvaluation(id) {
        return clone(evaluations.get(id) ?? EMPTY_EVALUATION);
      },
      async systemSaveEvaluation(id, evaluation) {
        const { trust, findings, claims, statistics, bias, relevance, specialtyReview, references } = evaluation;
        if (analyses.has(id)) evaluations.set(id, clone({ trust, findings, claims, statistics, bias, relevance, specialtyReview, references }));
      },
      async systemSaveClassification(id, input) {
        const a = analyses.get(id);
        if (!a) return;
        const p = papers.get(a.paperId)!;
        p.studyType = input.classification.design;
        p.specialtySlug = input.classification.specialtySlug;
        a.designClassification = structuredClone(input.classification);
      },
      async systemSaveScores(id, input) {
        const a = analyses.get(id);
        if (a) Object.assign(a, { scores: { ...input.scores }, overallScore: input.overallScore, evidenceLevel: input.evidenceLevel });
      },
    },
  };
}
