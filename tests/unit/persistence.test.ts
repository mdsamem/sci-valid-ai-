// Fase 5: persistencia de la evaluación completa y consultas de biblioteca/dashboard.
import { describe, expect, it } from "vitest";
import { DEMO_ANALYSIS } from "@/demo/fixtures";
import { parseLibraryQuery } from "@/lib/library";
import { toAnalysisView } from "@/server/mappers/analysis-view";
import { libraryOrderBy, libraryWhere } from "@/server/repositories/library-where";
import { createMemoryRepositories } from "@/server/repositories/memory";
import type { Repositories } from "@/server/repositories/types";
import { ANALYSIS_STEPS, type StudyDesign } from "@/types/analysis";

async function addAnalysis(repos: Repositories, userId: string, opts: { title: string; design: StudyDesign; score: number | null; specialty?: string; critical?: number; status?: "COMPLETED" | "PROCESSING" }) {
  const { analysisId } = await repos.analyses.createFromUpload({
    userId,
    paper: { title: opts.title, doi: null, pmid: null, studyType: opts.design, metadataProvenance: "PDF_TEXT" },
    file: { storageKey: `k/${Math.random()}`, originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: String(Math.random()), pageCount: 1 },
    mode: "DEMO", pipelineVersion: "t", scoringVersion: "t",
    steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
  });
  if (opts.specialty) {
    await repos.analyses.systemSaveClassification(analysisId, {
      classification: { version: "1", design: opts.design, confidence: "HIGH", provenance: "HEURISTIC", alternative: null, reportingGuidelines: [], evidence: [], specialtySlug: opts.specialty, specialtyTerms: [] },
      specialtyName: "Anatomía Patológica",
    });
  }
  await repos.analyses.systemSaveScores(analysisId, { scores: DEMO_ANALYSIS.scores, overallScore: opts.score, evidenceLevel: null });
  await repos.analyses.systemSaveEvaluation(analysisId, {
    ...DEMO_ANALYSIS,
    findings: Array.from({ length: opts.critical ?? 0 }, (_, i) => ({ id: `f${i}`, type: "CRITICAL_CONCERN" as const, severity: "CRITICAL" as const, title: "x", description: "y", provenance: "LLM" as const })),
  });
  await repos.analyses.systemSetStatus(analysisId, opts.status ?? "COMPLETED");
  return analysisId;
}

describe("evaluación completa: guardar → leer → vista", () => {
  it("conserva hallazgos, claims, estadística, sesgos, relevancia y revisión de Patología", async () => {
    const repos = createMemoryRepositories();
    const u = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
    const id = await addAnalysis(repos, u.id, { title: "T", design: "PROGNOSTIC_MODEL", score: 82, specialty: "pathology" });
    await repos.analyses.systemSaveEvaluation(id, { ...DEMO_ANALYSIS });
    const view = toAnalysisView((await repos.analyses.findWithPaper(id, u.id))!);
    expect(view.findings.map((f) => f.title)).toEqual(DEMO_ANALYSIS.findings.map((f) => f.title));
    expect(view.claims).toEqual(DEMO_ANALYSIS.claims);
    expect(view.statistics).toEqual(DEMO_ANALYSIS.statistics);
    expect(view.bias).toEqual(DEMO_ANALYSIS.bias);
    expect(view.relevance).toEqual(DEMO_ANALYSIS.relevance);
    expect(view.specialtyReview).toEqual(DEMO_ANALYSIS.specialtyReview);
    expect(view.trust).toEqual(DEMO_ANALYSIS.trust);
    expect(view.paper.specialty).toBe("Anatomía Patológica");
    expect(view.isSample).toBe(false);
  });
});

describe("biblioteca y dashboard desde el repositorio", () => {
  it("filtra, ordena, cuenta alertas y aísla usuarios", async () => {
    const repos = createMemoryRepositories();
    const ana = await repos.users.create({ name: "Ana", email: "ana@x.co", passwordHash: "x", institution: null });
    const beto = await repos.users.create({ name: "Beto", email: "beto@x.co", passwordHash: "x", institution: null });
    await addAnalysis(repos, ana.id, { title: "PD-L1 accuracy", design: "DIAGNOSTIC_ACCURACY", score: 85, specialty: "pathology" });
    await addAnalysis(repos, ana.id, { title: "Mobilisation trial", design: "RANDOMIZED_CONTROLLED_TRIAL", score: 64, critical: 2 });
    await addAnalysis(repos, ana.id, { title: "Pending", design: "UNKNOWN", score: null, status: "PROCESSING" });
    await addAnalysis(repos, beto.id, { title: "Beto's paper", design: "CASE_REPORT", score: 90 });

    const all = await repos.analyses.listSummaries(ana.id, parseLibraryQuery({}));
    expect(all.length).toBe(3);
    expect(all.some((a) => a.title === "Beto's paper")).toBe(false);

    const byScore = await repos.analyses.listSummaries(ana.id, parseLibraryQuery({ sort: "score_asc" }));
    expect(byScore.map((a) => a.overallScore)).toEqual([64, 85, null]); // sin puntuación al final

    const patho = await repos.analyses.listSummaries(ana.id, parseLibraryQuery({ specialty: "pathology" }));
    expect(patho.map((a) => a.title)).toEqual(["PD-L1 accuracy"]);
    expect((await repos.analyses.listSummaries(ana.id, parseLibraryQuery({ q: "TRIAL" })))[0]?.criticalConcerns).toBe(2);
    expect((await repos.analyses.listSummaries(ana.id, parseLibraryQuery({}), 1)).length).toBe(1);

    expect(await repos.analyses.stats(ana.id)).toEqual({ total: 3, completed: 2, averageScore: 75, highEvidence: 1, withCriticalAlerts: 1 });
    expect(await repos.analyses.facets(ana.id)).toEqual({
      specialties: [{ slug: "pathology", name: "Anatomía Patológica" }],
      designs: ["DIAGNOSTIC_ACCURACY", "RANDOMIZED_CONTROLLED_TRIAL", "UNKNOWN"],
    });
    expect((await repos.analyses.stats(beto.id)).total).toBe(1);
  });
});

describe("traducción de filtros a Prisma", () => {
  it("construye el where con userId siempre presente", () => {
    expect(libraryWhere("u1", parseLibraryQuery({}))).toEqual({ userId: "u1" });
    expect(
      libraryWhere("u1", parseLibraryQuery({ q: "pd-l1", minScore: "70", from: "2026-11-01", to: "2026-11-30", specialty: "pathology", design: "DIAGNOSTIC_ACCURACY", status: "PROCESSING" })),
    ).toEqual({
      userId: "u1",
      overallScore: { not: null, gte: 70 },
      createdAt: { gte: new Date("2026-11-01T00:00:00.000Z"), lt: new Date("2026-12-01T00:00:00.000Z") },
      status: { in: ["PROCESSING", "QUEUED"] },
      paper: { title: { contains: "pd-l1", mode: "insensitive" }, studyType: "DIAGNOSTIC_ACCURACY", specialty: { slug: "pathology" } },
    });
    expect(libraryWhere("u1", parseLibraryQuery({ specialty: "none" }))).toEqual({ userId: "u1", paper: { specialtyId: null } });
  });
  it("ordena sin puntuación al final", () => {
    expect(libraryOrderBy("score_desc")[0]).toEqual({ overallScore: { sort: "desc", nulls: "last" } });
  });
});
