// Fase 6: extracción y clasificación sobre artículos SINTÉTICOS (tests/fixtures/papers).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyStudyDesign } from "@/server/extraction/design";
import { extractPaper, joinLines } from "@/server/extraction/paper";
import { extractPdfText } from "@/server/pdf/extract";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { ANALYSIS_STEPS } from "@/types/analysis";

const DIR = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures", "papers");
const load = async (f: string) => extractPaper(await extractPdfText(new Uint8Array(readFileSync(path.join(DIR, f)))));

describe("extracción de metadatos y secciones", () => {
  it("artículo a dos columnas de Patología", async () => {
    const p = await load("diagnostic-ihc-pathology.pdf");
    expect(p.title.value).toBe("Diagnostic accuracy of PD-L1 immunohistochemistry (clone 22C3) in lung adenocarcinoma biopsies compared with resection specimens");
    expect(p.authors.value).toEqual(["A. Example", "B. Sample", "C. Placeholder"]);
    expect(p.doi.value).toBe("10.5555/synthetic.0001");
    expect(p.year.value).toBe(2024);
    expect(p.abstract.value?.startsWith("Background: Small biopsies")).toBe(true);
    expect(p.sections.map((s) => s.kind)).toEqual(["introduction", "methods", "results", "discussion"]);
    // Las columnas no se mezclan: el texto de Métodos queda en Métodos.
    expect(p.sections[1]!.text.includes("Haematoxylin and eosin")).toBe(true);
    expect(p.sections[1]!.text.includes("Positive predictive value")).toBe(false);
    // Las referencias quedan fuera del cuerpo evaluado.
    expect(p.bodyText.includes("randomized controlled trial of something else")).toBe(false);
    expect(p.referencesText.includes("randomized controlled trial of something else")).toBe(true);
  });

  it("PMID, y nada inventado cuando falta información", async () => {
    expect((await load("rct.pdf")).pmid.value).toBe("99999901");
    const bare = await load("no-headings.pdf");
    expect(bare.abstract.value).toBeNull();
    expect(bare.doi.value).toBeNull();
    expect(bare.year.value).toBeNull();
    expect(bare.journal.value).toBeNull();
    expect(bare.sections.length).toBe(0);
    expect(bare.bodyText.length > 100).toBe(true);
  });

  it("deshace los guiones de fin de línea sin romper rangos numéricos", () => {
    expect(joinLines(["immuno-", "histochemistry was"])).toBe("immunohistochemistry was");
    expect(joinLines(["pages 101-", "110"])).toBe("pages 101- 110");
  });
});

describe("clasificación del diseño", () => {
  const cases: [string, string, string[], string | null][] = [
    ["diagnostic-ihc-pathology.pdf", "DIAGNOSTIC_ACCURACY", ["STARD"], "pathology"],
    ["rct.pdf", "RANDOMIZED_CONTROLLED_TRIAL", ["CONSORT"], null],
    ["case-report.pdf", "CASE_REPORT", ["CARE"], "pathology"],
    ["meta-analysis.pdf", "META_ANALYSIS", ["PRISMA"], null],
    ["prognostic-model.pdf", "PROGNOSTIC_MODEL", ["TRIPOD"], "pathology"],
  ];
  for (const [file, design, guidelines, specialty] of cases) {
    it(`${file} → ${design}`, async () => {
      const r = classifyStudyDesign(await load(file));
      expect(r.design.value).toBe(design);
      expect(r.confidence).toBe("HIGH");
      expect(r.reportingGuidelines).toEqual(guidelines);
      expect(r.specialtySlug).toBe(specialty);
      expect(r.evidence.length > 0 && r.evidence.every((e) => e.quote.toLowerCase().includes(e.term.toLowerCase()))).toBe(true);
    });
  }

  it("las referencias citadas no cuentan como evidencia", async () => {
    const r = classifyStudyDesign(await load("diagnostic-ihc-pathology.pdf"));
    expect(r.evidence.some((e) => /randomi[sz]ed/i.test(e.term))).toBe(false);
  });

  it("señal débil ⇒ UNKNOWN, no se adivina", async () => {
    const r = classifyStudyDesign(await load("no-headings.pdf"));
    expect(r.design.value).toBe("UNKNOWN");
    expect(r.reportingGuidelines).toEqual([]);
  });
});

describe("pipeline con extracción real", () => {
  it("guarda metadatos, resumen de extracción, diseño y especialidad", async () => {
    const repos = createMemoryRepositories();
    const storage = createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-")));
    const user = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
    const bytes = new Uint8Array(readFileSync(path.join(DIR, "diagnostic-ihc-pathology.pdf")));
    await storage.put("users/u/p.pdf", bytes, "application/pdf");
    const { analysisId } = await repos.analyses.createFromUpload({
      userId: user.id,
      paper: { title: null, doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
      file: { storageKey: "users/u/p.pdf", originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: bytes.length, sha256: "x", pageCount: 1 },
      mode: "DEMO", pipelineVersion: "t", scoringVersion: "t",
      steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
    });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: false });
    const r = (await repos.analyses.findWithPaper(analysisId, user.id))!;
    expect(r.analysis.status).toBe("COMPLETED");
    expect(r.paper.studyType).toBe("DIAGNOSTIC_ACCURACY");
    expect(r.paper.specialtySlug).toBe("pathology");
    expect(r.paper.doi).toBe("10.5555/synthetic.0001");
    expect(r.analysis.extractionSummary?.fields.doi?.provenance).toBe("PDF_TEXT");
    expect(r.analysis.extractionSummary?.fields.authors?.provenance).toBe("HEURISTIC");
    expect(r.analysis.designClassification?.reportingGuidelines).toEqual(["STARD"]);
    expect(r.analysis.overallScore).toBeNull(); // sin modelo: nada que puntuar
    const steps = (await repos.analyses.findStatus(analysisId, user.id))!.steps;
    expect(steps[1]!.message).toBe("Diagnostic accuracy (high confidence) · Anatomía Patológica.");
  });
});
