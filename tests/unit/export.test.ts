// Fase 9: exportación del informe a PDF y Word.
import JSZip from "jszip";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_ANALYSIS } from "@/demo/fixtures";
import { createMemoryRateLimiter } from "@/server/auth/rate-limit";
import { getEnv } from "@/server/config/env";
import { registerHandler } from "@/server/handlers/auth";
import type { AppDeps } from "@/server/handlers/deps";
import { exportFilename, exportHandler } from "@/server/handlers/export";
import { extractPdfText } from "@/server/pdf/extract";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { renderDocx } from "@/server/report/docx";
import { buildReportModel } from "@/server/report/model";
import { renderPdf, toWinAnsi } from "@/server/report/pdf";
import { createLocalStorage } from "@/server/storage/local";
import { ANALYSIS_STEPS } from "@/types/analysis";

const TITLES = ["Article information", "Study design", "Methodology", "Statistical audit", "Bias assessment", "Claims vs evidence", "Pathology review", "Global relevance", "Overall score", "Final assessment", "Limitations", "References"];

describe("modelo del informe", () => {
  it("tiene las 12 secciones en orden y marca los ejemplos", () => {
    const m = buildReportModel(DEMO_ANALYSIS, new Date("2026-12-09T00:00:00Z"));
    expect(m.sections.map((s) => s.title)).toEqual(TITLES);
    expect(m.banner.kind).toBe("sample");
  });

  it("sin IA: dice 'Not assessed', no inventa contenido", () => {
    const bare = { ...DEMO_ANALYSIS, isSample: false, mode: "DEMO" as const, statistics: [], bias: [], claims: [], findings: [], relevance: null, trust: { ...DEMO_ANALYSIS.trust, mainStrength: null, conclusionsNote: null }, scores: { ...DEMO_ANALYSIS.scores, methodology: null } };
    const m = buildReportModel(bare);
    expect(m.banner.kind).toBe("no_ai");
    for (const t of ["Methodology", "Statistical audit", "Bias assessment", "Claims vs evidence", "Global relevance", "Final assessment"]) {
      expect(m.sections.find((s) => s.title === t)!.blocks).toEqual([{ kind: "note", text: "Not assessed in this analysis." }]);
    }
  });
});

describe("PDF", () => {
  it("translitera caracteres que las fuentes estándar no tienen", () => {
    expect(toWinAnsi("κ ≥ 0.8 — “ok” · ñáü 🧪")).toBe("kappa >= 0.8 — “ok” · ñáü ?");
  });

  it("se genera y contiene título, secciones, aviso DEMO y paginación", async () => {
    const bytes = await renderPdf(buildReportModel(DEMO_ANALYSIS, new Date("2026-12-09T00:00:00Z")));
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const text = (await extractPdfText(bytes)).pages.join("\n");
    for (const t of TITLES) expect(text.includes(t)).toBe(true);
    expect(text.includes("DEMO DATA")).toBe(true);
    expect(text.includes("Demo paper — illustrative sample")).toBe(true);
    expect(/1 \/ \d/.test(text)).toBe(true);
  });
});

describe("Word", () => {
  it("es un .docx válido con las secciones", async () => {
    const bytes = await renderDocx(buildReportModel(DEMO_ANALYSIS));
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    for (const t of TITLES) expect(xml.includes(t)).toBe(true);
    expect(xml.includes("DEMO DATA")).toBe(true);
  });
});

describe("GET /api/analyses/:id/export", () => {
  it("auth, formato, dueño, estado y nombre de archivo seguro", async () => {
    const repos = createMemoryRepositories();
    const d = {
      repos, env: getEnv({ NODE_ENV: "test", APP_URL: "http://localhost:3000" }),
      storage: createLocalStorage(mkdtempSync(path.join(tmpdir(), "s-"))), jobs: { enqueue() {} },
      limiters: { login: createMemoryRateLimiter(5, 1e5), register: createMemoryRateLimiter(9, 1e5), upload: createMemoryRateLimiter(5, 1e5), lookup: createMemoryRateLimiter(5, 1e5) },
      inspectPdf: async () => ({ ok: false as const, reason: "corrupt" as const, message: "" }), llmConnected: false,
    } satisfies AppDeps;
    const signup = async (email: string) => {
      const res = await registerHandler(d)(new Request("http://localhost:3000/api/register", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ name: "Ana Ruiz", email, password: "patologia2026" }) }));
      return res.headers.get("set-cookie")!.split(";")[0]!;
    };
    const ana = await signup("ana@x.co");
    const beto = await signup("beto@x.co");
    const get = (id: string, q: string, cookie = ana) => exportHandler(d)(new Request(`http://localhost:3000/api/analyses/${id}/export?${q}`, { headers: { cookie } }), id);

    expect((await get("demo", "format=pdf", "")).status).toBe(401);
    expect((await get("demo", "format=html")).status).toBe(400);

    const ok = await get("demo", "format=pdf");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/pdf");
    expect(ok.headers.get("content-disposition")).toBe('attachment; filename="SCI-VALID report - Demo paper illustrative sample not a real article.pdf"');

    const anaUser = (await repos.users.findByEmail("ana@x.co"))!;
    const { analysisId } = await repos.analyses.createFromUpload({
      userId: anaUser.id,
      paper: { title: "Ana's paper", doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
      file: { storageKey: "k", originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "x", pageCount: 1 },
      mode: "DEMO", pipelineVersion: "t", scoringVersion: "t",
      steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
    });
    expect((await get(analysisId, "format=docx")).status).toBe(409); // aún no termina
    await repos.analyses.systemSetStatus(analysisId, "COMPLETED");
    expect((await get(analysisId, "format=docx", beto)).status).toBe(404); // de otro usuario
    const docx = await get(analysisId, "format=docx");
    expect(docx.status).toBe(200);
    expect(docx.headers.get("content-disposition")).toBe('attachment; filename="SCI-VALID report - Ana s paper.docx"');
  });

  it("nombre de archivo sin caracteres problemáticos", () => {
    expect(exportFilename('PD-L1 "22C3" & Ki-67: ≥50% / <1%', "pdf")).toBe("SCI-VALID report - PD-L1 22C3 Ki-67 50 1.pdf");
    expect(exportFilename("Anatomía patológica", "docx")).toBe("SCI-VALID report - Anatomia patologica.docx");
  });
});
