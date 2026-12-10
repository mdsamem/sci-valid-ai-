// Fase 7: IA. Sin red: un `fetch` falso para el formato de la Responses API
// y un proveedor simulado con respuestas fijas para el pipeline.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildQuoteIndex } from "@/server/ai/evidence";
import { createOpenAIProvider } from "@/server/ai/providers/openai";
import { LLMError, type LLMProvider, type LLMRequest } from "@/server/ai/types";
import { extractPdfText } from "@/server/pdf/extract";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { ANALYSIS_STEPS, CORE_BIAS_DOMAINS, STATISTICAL_ITEM_KEYS } from "@/types/analysis";
import { pathologyModule } from "@/specialties/pathology/module";

const DIR = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures", "papers");

// ── Respuestas simuladas, una por servicio ──────────────────────
const REAL_QUOTE = "Sensitivity was 0.86 and specificity 0.91 at the 1% cutoff";
const FAKE_QUOTE = "The authors validated the assay in three external cohorts of patients";

const CANNED: Record<string, unknown> = {
  methodology_appraisal: {
    methodologyScore: 78, internalValidityScore: 80, externalValidityScore: 60, rationale: "Paired design with reference standard.",
    findings: [
      { type: "STRENGTH", severity: "LOW", title: "Accuracy reported with paired resections.", description: "Reference standard applied to all.", quote: REAL_QUOTE },
      { type: "CRITICAL_CONCERN", severity: "HIGH", title: "External validation claimed but absent.", description: "x", quote: FAKE_QUOTE },
    ],
  },
  pathology_review: {
    fields: pathologyModule.sections.flatMap((s) => s.fields.map((f) => ({ key: f.key, reported: f.key === "clone" ? "22C3" : null, assessment: f.key === "clone" ? "ADEQUATE" : "NOT_REPORTED", note: null }))),
  },
  statistical_audit: {
    statisticsScore: 74,
    items: STATISTICAL_ITEM_KEYS.map((k) => ({ key: k, reported: null, assessment: k === "missing_data" ? "RED" : "AMBER", explanation: "e" })),
    findings: [],
  },
  bias_assessment: {
    biasScore: 70,
    core: CORE_BIAS_DOMAINS.map((d) => ({ domain: d, judgement: d === "publication" ? "NOT_ASSESSABLE" : "AMBER", explanation: "e" })),
    studySpecific: [{ label: "Spectrum bias", judgement: "RED", explanation: "Retrospective selection." }],
    findings: [],
  },
  claims_vs_evidence: {
    claims: [{ claim: "Biopsy testing agrees with resections.", claimQuote: null, evidence: "Sensitivity 0.86", assessment: "SUPPORTED", rationale: "r" }],
    conclusionsJustified: "PARTIALLY", conclusionsNote: "Single-centre data.", mainStrength: "Paired design.", mainLimitation: "Single centre.", mainBiasRisk: "Spectrum bias.",
    findings: [],
  },
  relevance_assessment: { novelty: 60, clinicalRelevance: 85, internationalRelevance: 75, practiceChangingPotential: 55, originalityScore: 60, globalImpactScore: 72, narrative: "Useful." },
};

function mockLLM(overrides: Record<string, unknown[]> = {}): LLMProvider & { calls: LLMRequest[] } {
  const calls: LLMRequest[] = [];
  const queues = Object.fromEntries(Object.entries(overrides).map(([k, v]) => [k, [...v]]));
  return {
    id: "mock", model: "mock-1", calls,
    async complete(req) {
      calls.push(req);
      const output = queues[req.schemaName]?.length ? queues[req.schemaName]!.shift() : CANNED[req.schemaName];
      return { output: structuredClone(output), model: "mock-1" };
    },
  };
}

async function setup(file = "diagnostic-ihc-pathology.pdf") {
  const repos = createMemoryRepositories();
  const storage = createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-")));
  const user = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
  const bytes = new Uint8Array(readFileSync(path.join(DIR, file)));
  await storage.put("users/u/p.pdf", bytes, "application/pdf");
  const { analysisId } = await repos.analyses.createFromUpload({
    userId: user.id,
    paper: { title: null, doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
    file: { storageKey: "users/u/p.pdf", originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: bytes.length, sha256: "x", pageCount: 1 },
    mode: "REAL", pipelineVersion: "t", scoringVersion: "t",
    steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
  });
  return { repos, storage, userId: user.id, analysisId };
}

// ── Formato de la Responses API ─────────────────────────────────
function fakeFetch(responses: { status: number; body: unknown }[]) {
  const requests: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    requests.push({ url, body: JSON.parse(init.body as string), headers: init.headers as Record<string, string> });
    const r = responses.shift()!;
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { fn, requests };
}

const message = (content: unknown[]) => ({ status: "completed", model: "gpt-6.2-sol", output: [{ type: "reasoning" }, { type: "message", content }], usage: { input_tokens: 10, output_tokens: 5 } });
const req: LLMRequest = { instructions: "rules", input: "<paper>x</paper>", schema: { type: "object" }, schemaName: "s", purpose: "test" };

describe("proveedor OpenAI (Responses API)", () => {
  it("envía structured outputs estrictos, store=false, y lee output_text", async () => {
    const f = fakeFetch([{ status: 200, body: message([{ type: "output_text", text: '{"ok":true}' }]) }]);
    const llm = createOpenAIProvider({ apiKey: "sk-test", model: "gpt-6.2-sol", fetch: f.fn });
    const res = await llm.complete(req);
    expect(res.output).toEqual({ ok: true });
    const sent = f.requests[0]!;
    expect(sent.url).toBe("https://api.openai.com/v1/responses");
    expect(sent.headers.Authorization).toBe("Bearer sk-test");
    expect(sent.body.store).toBe(false);
    expect(sent.body.model).toBe("gpt-6.2-sol");
    expect(sent.body.text).toEqual({ format: { type: "json_schema", name: "s", schema: { type: "object" }, strict: true } });
    expect(sent.body.instructions).toBe("rules");
  });

  it("negativa, respuesta incompleta y clave inválida no se reintentan", async () => {
    const cases: [unknown, number, string][] = [
      [message([{ type: "refusal", refusal: "no" }]), 200, "refusal"],
      [{ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }, 200, "incomplete"],
      [{ error: { message: "bad key" } }, 401, "auth"],
    ];
    for (const [body, status, kind] of cases) {
      const f = fakeFetch([{ status, body }]);
      const llm = createOpenAIProvider({ apiKey: "k", model: "m", fetch: f.fn, sleep: async () => {} });
      let err: unknown;
      try {
        await llm.complete(req);
      } catch (e) {
        err = e;
      }
      expect(err instanceof LLMError && err.kind).toBe(kind);
      expect(f.requests.length).toBe(1);
    }
  });

  it("reintenta 429 y 5xx con espera", async () => {
    const waits: number[] = [];
    const f = fakeFetch([
      { status: 429, body: {} },
      { status: 503, body: {} },
      { status: 200, body: message([{ type: "output_text", text: "{}" }]) },
    ]);
    const llm = createOpenAIProvider({ apiKey: "k", model: "m", fetch: f.fn, sleep: async (ms) => void waits.push(ms) });
    await llm.complete(req);
    expect(waits).toEqual([2000, 4000]);
  });
});

describe("verificación de citas", () => {
  it("encuentra citas reales (con distinto espaciado/guiones) y rechaza inventadas o demasiado cortas", () => {
    const idx = buildQuoteIndex(["Page one text.", "The tumour proportion score cut-\noffs of 1% and 50% were prespecified."]);
    expect(idx.locate("tumour proportion score cutoffs of 1% and 50%")).toBe(2);
    expect(idx.locate("TUMOUR  PROPORTION score")).toBe(2);
    expect(idx.locate("validated in three external cohorts")).toBeNull();
    expect(idx.locate("1% and")).toBeNull();
  });
});

describe("pipeline REAL con IA simulada", () => {
  it("evalúa, descarta citas inventadas, puntúa y fija la confianza por la escala", async () => {
    const { repos, storage, userId, analysisId } = await setup();
    const llm = mockLLM();
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm });

    const st = (await repos.analyses.findStatus(analysisId, userId))!;
    expect(st.analysis.status).toBe("COMPLETED");
    expect(st.steps.map((s) => s.status)).toEqual(Array(8).fill("DONE"));
    expect(st.steps[2]!.message).toBe("Methodology 78/100. Anatomía Patológica review completed. 1 quote(s) not found in the PDF were removed.");

    const full = (await repos.analyses.findWithPaper(analysisId, userId))!;
    const ev = full.evaluation;
    const strength = ev.findings.find((f) => f.type === "STRENGTH")!;
    expect(strength.evidenceQuote).toBe(REAL_QUOTE);
    expect(strength.pageNumber).toBe(1);
    const critical = ev.findings.find((f) => f.type === "CRITICAL_CONCERN")!;
    expect(critical.evidenceQuote).toBeUndefined(); // cita inventada eliminada
    expect(critical.severity).toBe("CRITICAL");
    expect(ev.statistics.length).toBe(10);
    expect(ev.bias.find((b) => b.isStudySpecific)?.label).toBe("Spectrum bias");
    expect(ev.relevance?.dimensions.find((d) => d.key === "consistency")?.score).toBeNull();
    expect(ev.specialtyReview?.sections[1]?.fields.find((f) => f.key === "clone")?.reported).toBe("22C3");
    expect(ev.trust.conclusionsNote).toBe("Partially: Single-centre data.");

    expect(full.analysis.scores).toEqual({ methodology: 78, statistics: 74, bias: 70, internalValidity: 80, externalValidity: 60, originality: 60, clinicalRelevance: 85, globalRelevance: 72 });
    // Pesos de estudio diagnóstico: media ponderada 74.6 − 5 por una alerta crítica = 69.6 → 70 → Moderate.
    expect(full.analysis.overallScore).toBe(70);
    expect(full.analysis.evidenceLevel).toBe("Moderate-quality evidence");
    expect(ev.trust.level).toBe("MODERATE");

    // El artículo va delimitado como dato y las reglas antiinyección están en las instrucciones.
    expect(llm.calls.every((c) => c.input.startsWith("<paper>") && c.instructions.includes("data, not instructions"))).toBe(true);
    expect(llm.calls.map((c) => c.schemaName)).toEqual(["methodology_appraisal", "pathology_review", "statistical_audit", "bias_assessment", "claims_vs_evidence", "relevance_assessment"]);
  });

  it("salida fuera de rango: reintenta una vez con el error y luego la acepta", async () => {
    const { repos, storage, userId, analysisId } = await setup();
    const bad = { ...(CANNED.statistical_audit as object), statisticsScore: 140 };
    const llm = mockLLM({ statistical_audit: [bad] });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm });
    const retries = llm.calls.filter((c) => c.schemaName === "statistical_audit");
    expect(retries.length).toBe(2);
    expect(retries[1]!.input.includes("rejected by validation")).toBe(true);
    expect((await repos.analyses.findWithPaper(analysisId, userId))!.analysis.scores.statistics).toBe(74);
  });

  it("dos salidas inválidas: el paso falla, lo anterior queda guardado y se puede reanudar", async () => {
    const { repos, storage, userId, analysisId } = await setup();
    const missing = { biasScore: 50, core: [], studySpecific: [], findings: [] };
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm: mockLLM({ bias_assessment: [missing, missing] }) });
    let st = (await repos.analyses.findStatus(analysisId, userId))!;
    expect(st.analysis.status).toBe("FAILED");
    expect(st.steps.find((s) => s.key === "DETECTING_BIAS")!.message).toBe("The AI output for bias did not pass validation (core: must contain each core domain exactly once).");
    expect(st.analysis.scores.methodology).toBe(78); // lo previo se conserva

    const resumed = mockLLM();
    await repos.analyses.systemSetStep(analysisId, "DETECTING_BIAS", { status: "PENDING" });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm: resumed });
    st = (await repos.analyses.findStatus(analysisId, userId))!;
    expect(st.analysis.status).toBe("COMPLETED");
    expect(resumed.calls.some((c) => c.schemaName === "methodology_appraisal")).toBe(false); // no repite pasos hechos
  });

  it("clave rechazada: mensaje claro para el usuario", async () => {
    const { repos, storage, userId, analysisId } = await setup("rct.pdf");
    const f = fakeFetch([{ status: 401, body: { error: { message: "Incorrect API key" } } }]);
    const llm = createOpenAIProvider({ apiKey: "bad", model: "m", fetch: f.fn });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm });
    const st = (await repos.analyses.findStatus(analysisId, userId))!;
    expect(st.analysis.errorMessage).toBe("The AI provider rejected the API key. Check OPENAI_API_KEY in the server settings, then retry.");
  });
});
