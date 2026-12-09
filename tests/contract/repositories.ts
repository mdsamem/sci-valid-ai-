// Contrato de repositorios: las MISMAS pruebas para la implementación en
// memoria (siempre) y para PostgreSQL/Prisma (con TEST_DATABASE_URL).
// Si ambas pasan, la app se comporta igual en pruebas y en producción.
import { describe, expect, it } from "vitest";
import { DEMO_ANALYSIS } from "@/demo/fixtures";
import { parseLibraryQuery } from "@/lib/library";
import type { Repositories } from "@/server/repositories/types";
import { ANALYSIS_STEPS, type StudyDesign } from "@/types/analysis";

type Factory = () => Promise<Repositories>;

let seq = 0;
const uniq = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

async function newUser(r: Repositories) {
  return r.users.create({ name: "Test User", email: `u-${uniq()}@example.org`, passwordHash: "scrypt$x", institution: null });
}

async function newAnalysis(r: Repositories, userId: string, title = "Paper", design: StudyDesign = "UNKNOWN") {
  return r.analyses.createFromUpload({
    userId,
    paper: { title, doi: null, pmid: null, studyType: design, metadataProvenance: "PDF_TEXT" },
    file: { storageKey: `users/${userId}/papers/${uniq()}.pdf`, originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: 10, sha256: uniq(), pageCount: 3 },
    mode: "DEMO",
    pipelineVersion: "t",
    scoringVersion: "t",
    steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
  });
}

export function repositoryContract(name: string, factory: Factory) {
  describe(`contrato de repositorios — ${name}`, () => {
    it("usuarios: email único", async () => {
      const r = await factory();
      const u = await newUser(r);
      expect((await r.users.findByEmail(u.email))?.id).toBe(u.id);
      let threw = false;
      try {
        await r.users.create({ name: "X", email: u.email, passwordHash: "x", institution: null });
      } catch (e) {
        threw = (e as { code?: string }).code === "P2002";
      }
      expect(threw).toBe(true);
    });

    it("sesiones: crear, buscar por hash, renovar, borrar caducadas", async () => {
      const r = await factory();
      const u = await newUser(r);
      const hash = uniq();
      const s = await r.sessions.create({ userId: u.id, tokenHash: hash, expiresAt: new Date(Date.now() + 1000), userAgent: null });
      expect((await r.sessions.findByTokenHash(hash))?.userId).toBe(u.id);
      await r.sessions.updateExpiry(s.id, new Date(Date.now() - 1000));
      expect((await r.sessions.deleteExpired(new Date())) >= 1).toBe(true);
      expect(await r.sessions.findByTokenHash(hash)).toBeNull();
    });

    it("análisis: alta transaccional, estado por dueño y 404 para otros", async () => {
      const r = await factory();
      const [a, b] = [await newUser(r), await newUser(r)];
      const { analysisId } = await newAnalysis(r, a.id);
      const st = (await r.analyses.findStatus(analysisId, a.id))!;
      expect(st.analysis.status).toBe("QUEUED");
      expect(st.steps.map((s) => s.key)).toEqual(ANALYSIS_STEPS.map((s) => s.key));
      expect(await r.analyses.findStatus(analysisId, b.id)).toBeNull();
      expect(await r.analyses.findWithPaper(analysisId, b.id)).toBeNull();
    });

    it("pipeline: pasos, estado, extracción, clasificación y puntuaciones", async () => {
      const r = await factory();
      const u = await newUser(r);
      const { analysisId } = await newAnalysis(r, u.id);
      await r.analyses.systemSetStep(analysisId, "READING_PAPER", { status: "DONE", message: "ok", finishedAt: new Date() });
      await r.analyses.systemSaveExtraction(analysisId, {
        paper: { title: "Extracted title", authors: ["A. B"], journal: "J", year: 2024, doi: "10.5555/x.1", pmid: "123", abstract: "Abs" },
        extractedText: "full text",
        summary: { version: "1", pageCount: 3, wordCount: 100, abstractFound: true, referencesFound: false, sections: [], fields: { title: { provenance: "PDF_TEXT", page: 1 } }, verifiedBy: ["Crossref"] },
      });
      await r.analyses.systemSaveClassification(analysisId, {
        classification: { version: "1", design: "DIAGNOSTIC_ACCURACY", confidence: "HIGH", provenance: "HEURISTIC", alternative: null, reportingGuidelines: ["STARD"], evidence: [], specialtySlug: "pathology", specialtyTerms: ["H&E"] },
        specialtyName: "Anatomía Patológica",
      });
      await r.analyses.systemSaveScores(analysisId, { scores: DEMO_ANALYSIS.scores, overallScore: 82, evidenceLevel: "Moderate-quality evidence" });
      await r.analyses.systemSetStatus(analysisId, "COMPLETED", { completedAt: new Date() });
      const full = (await r.analyses.findWithPaper(analysisId, u.id))!;
      expect(full.paper).toMatchObject({ title: "Extracted title", journal: "J", year: 2024, doi: "10.5555/x.1", studyType: "DIAGNOSTIC_ACCURACY", specialtySlug: "pathology" });
      expect(full.analysis).toMatchObject({ status: "COMPLETED", overallScore: 82, scores: DEMO_ANALYSIS.scores });
      expect(full.analysis.extractionSummary?.verifiedBy).toEqual(["Crossref"]);
      expect(full.analysis.designClassification?.reportingGuidelines).toEqual(["STARD"]);
      expect((await r.analyses.findStatus(analysisId, u.id))!.steps[0]).toMatchObject({ status: "DONE", message: "ok" });
    });

    it("evaluación completa: ida y vuelta sin pérdidas e idempotente", async () => {
      const r = await factory();
      const u = await newUser(r);
      const { analysisId } = await newAnalysis(r, u.id);
      const ev = {
        trust: DEMO_ANALYSIS.trust,
        findings: DEMO_ANALYSIS.findings.map((f) => ({ ...f, category: "methodology" })),
        claims: DEMO_ANALYSIS.claims,
        statistics: DEMO_ANALYSIS.statistics,
        bias: DEMO_ANALYSIS.bias,
        relevance: DEMO_ANALYSIS.relevance,
        specialtyReview: DEMO_ANALYSIS.specialtyReview,
        references: [{ id: "x", citation: "Ref A. Title. J. 2024.", source: "PUBMED", pmid: "1", url: "https://pubmed.ncbi.nlm.nih.gov/1/", relation: "SUPPORTS" as const, note: "n" }],
      };
      await r.analyses.systemSaveEvaluation(analysisId, ev);
      await r.analyses.systemSaveEvaluation(analysisId, ev); // segunda vez: no duplica
      const got = await r.analyses.systemGetEvaluation(analysisId);
      expect(got.findings.map((f) => [f.title, f.category, f.type])).toEqual(ev.findings.map((f) => [f.title, f.category, f.type]));
      expect(got.claims.map((c) => [c.claim, c.assessment])).toEqual(ev.claims.map((c) => [c.claim, c.assessment]));
      expect(got.statistics).toEqual(ev.statistics);
      expect(got.bias).toEqual(ev.bias);
      expect(got.relevance).toEqual(ev.relevance);
      expect(got.specialtyReview).toEqual(ev.specialtyReview);
      expect(got.trust).toEqual(ev.trust);
      expect(got.references.map((x) => [x.citation, x.relation, x.note])).toEqual([["Ref A. Title. J. 2024.", "SUPPORTS", "n"]]);
    });

    it("biblioteca, estadísticas y facetas por usuario", async () => {
      const r = await factory();
      const [a, b] = [await newUser(r), await newUser(r)];
      const one = (await newAnalysis(r, a.id, "Alpha PD-L1", "DIAGNOSTIC_ACCURACY")).analysisId;
      const two = (await newAnalysis(r, a.id, "Beta trial", "RANDOMIZED_CONTROLLED_TRIAL")).analysisId;
      await newAnalysis(r, b.id, "Other user", "CASE_REPORT");
      await r.analyses.systemSaveScores(one, { scores: DEMO_ANALYSIS.scores, overallScore: 85, evidenceLevel: null });
      await r.analyses.systemSaveScores(two, { scores: DEMO_ANALYSIS.scores, overallScore: 60, evidenceLevel: null });
      await r.analyses.systemSetStatus(one, "COMPLETED");
      await r.analyses.systemSetStatus(two, "COMPLETED");
      await r.analyses.systemSaveEvaluation(two, { ...(await r.analyses.systemGetEvaluation(two)), findings: [{ id: "c", type: "CRITICAL_CONCERN", severity: "CRITICAL", title: "t", description: "d", provenance: "LLM" }] });

      const titles = (q: Record<string, string>) => r.analyses.listSummaries(a.id, parseLibraryQuery(q)).then((xs) => xs.map((x) => x.title));
      expect((await titles({})).length).toBe(2);
      expect(await titles({ q: "pd-l1" })).toEqual(["Alpha PD-L1"]);
      expect(await titles({ minScore: "70" })).toEqual(["Alpha PD-L1"]);
      expect(await titles({ sort: "score_asc" })).toEqual(["Beta trial", "Alpha PD-L1"]);
      expect(await titles({ design: "RANDOMIZED_CONTROLLED_TRIAL" })).toEqual(["Beta trial"]);
      expect((await r.analyses.listSummaries(a.id, parseLibraryQuery({ q: "beta" })))[0]?.criticalConcerns).toBe(1);
      expect(await r.analyses.stats(a.id)).toEqual({ total: 2, completed: 2, averageScore: 73, highEvidence: 1, withCriticalAlerts: 1 });
      expect((await r.analyses.facets(a.id)).designs).toEqual(["DIAGNOSTIC_ACCURACY", "RANDOMIZED_CONTROLLED_TRIAL"]);
    });

    it("caché de literatura con caducidad", async () => {
      const r = await factory();
      const key = uniq();
      await r.literatureCache.set("CROSSREF", key, { a: 1 }, new Date(Date.now() + 60_000));
      expect(await r.literatureCache.get("CROSSREF", key, new Date())).toEqual({ a: 1 });
      expect(await r.literatureCache.get("CROSSREF", key, new Date(Date.now() + 120_000))).toBeNull();
    });

    it("reserva del pipeline (lease): exclusiva, caduca y no aplica a análisis terminados", async () => {
      const r = await factory();
      const u = await newUser(r);
      const { analysisId } = await newAnalysis(r, u.id);
      const t0 = new Date();
      const at = (ms: number) => new Date(t0.getTime() + ms);
      expect(await r.analyses.systemClaim(analysisId, at(10_000), t0)).toBe(true);
      expect(await r.analyses.systemClaim(analysisId, at(10_000), at(1_000))).toBe(false);
      expect(await r.analyses.systemClaim(analysisId, at(30_000), at(20_000))).toBe(true); // la anterior caducó
      await r.analyses.systemRelease(analysisId);
      expect(await r.analyses.systemClaim(analysisId, at(10_000), t0)).toBe(true);
      await r.analyses.systemRelease(analysisId);
      await r.analyses.systemSetStatus(analysisId, "COMPLETED", { completedAt: t0 });
      expect(await r.analyses.systemClaim(analysisId, at(10_000), t0)).toBe(false);
      expect(await r.analyses.systemClaim("no-existe-123", at(10_000), t0)).toBe(false);
    });

    it("rate limit compartido: incremento, nueva ventana y borrado", async () => {
      const r = await factory();
      const key = `t:${uniq()}`;
      const t0 = new Date();
      expect((await r.rateLimits.increment(key, 60_000, t0)).count).toBe(1);
      const second = await r.rateLimits.increment(key, 60_000, new Date(t0.getTime() + 1_000));
      expect(second.count).toBe(2);
      expect(Math.abs(second.resetAt.getTime() - (t0.getTime() + 60_000)) < 5).toBe(true);
      expect((await r.rateLimits.increment(key, 60_000, new Date(t0.getTime() + 61_000))).count).toBe(1);
      await r.rateLimits.delete(key);
      expect((await r.rateLimits.increment(key, 60_000, t0)).count).toBe(1);
    });
  });
}
