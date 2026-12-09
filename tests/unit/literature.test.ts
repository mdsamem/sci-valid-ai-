// Fase 8: literatura científica, sin red. Un `fetch` falso devuelve JSON con
// la forma documentada de cada API (Crossref verificada contra una respuesta real).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "@/server/auth/rate-limit";
import { getEnv } from "@/server/config/env";
import type { AppDeps } from "@/server/handlers/deps";
import { lookupHandler } from "@/server/handlers/lookup";
import { registerHandler } from "@/server/handlers/auth";
import { findNctIds } from "@/server/literature/clinicaltrials";
import { createThrottledJson } from "@/server/literature/http";
import { createLiterature, findRelatedEvidence, searchTerms } from "@/server/literature/service";
import { extractPdfText } from "@/server/pdf/extract";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { identifierFromUrl, normalizeDoi, normalizePmid } from "@/lib/validation/identifiers";
import { ANALYSIS_STEPS } from "@/types/analysis";
import type { LLMProvider } from "@/server/ai/types";

const DIR = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures", "papers");

// ── Respuestas con la forma de cada API ────────────────────────
const CROSSREF = {
  status: "ok",
  "message-type": "work",
  message: {
    DOI: "10.5555/synthetic.0001",
    URL: "https://doi.org/10.5555/synthetic.0001",
    title: ["Diagnostic accuracy of PD-L1 immunohistochemistry in lung biopsies"],
    "container-title": ["Synthetic Journal of Surgical Pathology"],
    author: [{ given: "Ana", family: "Example" }, { given: "Beto", family: "Sample" }],
    issued: { "date-parts": [[2024, 3, 1]] },
    type: "journal-article",
  },
};
const ESEARCH = (ids: string[]) => ({ esearchresult: { count: String(ids.length), idlist: ids } });
const ESUMMARY = {
  result: {
    uids: ["90000001", "90000002"],
    "90000001": { uid: "90000001", title: "PD-L1 testing on small biopsies: a systematic review.", fulljournalname: "Synthetic Reviews", pubdate: "2023 Jan 5", authors: [{ name: "Reviewer R" }], articleids: [{ idtype: "doi", value: "10.5555/rev.1" }], pubtype: ["Systematic Review"] },
    "90000002": { uid: "90000002", title: "Diagnostic accuracy of PD-L1 immunohistochemistry in lung biopsies", fulljournalname: "Synthetic Journal of Surgical Pathology", pubdate: "2024", authors: [], articleids: [{ idtype: "doi", value: "10.5555/synthetic.0001" }], pubtype: ["Journal Article"] },
  },
};
const EPMC = {
  hitCount: 3,
  resultList: {
    result: [
      { id: "90000001", source: "MED", pmid: "90000001", doi: "10.5555/rev.1", title: "PD-L1 testing on small biopsies: a systematic review.", authorString: "Reviewer R, Other O.", journalInfo: { journal: { title: "Synthetic Reviews" } }, pubYear: "2023", abstractText: "<h4>Background</h4>Biopsy and resection agreement was <i>high</i>.", fullTextUrlList: { fullTextUrl: [{ availability: "Open access", documentStyle: "pdf", url: "https://europepmc.org/articles/PMC0000001?pdf=render" }] } },
      { id: "90000003", source: "MED", pmid: "90000003", doi: "10.5555/other.3", title: "Inter-observer variability of PD-L1 scoring", authorString: "Obs A.", journalTitle: "Synthetic Path", pubYear: "2022", abstractText: "Kappa values were moderate." },
      { id: "PPR1", source: "PPR", title: "", authorString: "" },
    ],
  },
};
const CTGOV_STUDY = { protocolSection: { identificationModule: { nctId: "NCT01234567", briefTitle: "Early Mobilisation Trial" }, statusModule: { overallStatus: "COMPLETED", startDateStruct: { date: "2021-02" } }, designModule: { studyType: "INTERVENTIONAL" }, sponsorCollaboratorsModule: { leadSponsor: { name: "Example Hospital" } } } };

function router(handlers: Record<string, (url: string) => { status: number; body: unknown }>) {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(url);
    const key = Object.keys(handlers).find((k) => url.includes(k));
    const r = key ? handlers[key]!(url) : { status: 404, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const ok = (body: unknown) => () => ({ status: 200, body });
const fastDeps = { sleep: async () => {}, now: () => 0 };

function lit(fetchFn: typeof fetch, repos = createMemoryRepositories()) {
  return createLiterature({ fetch: fetchFn, ...fastDeps, contactEmail: "dev@example.org", ncbiTool: "sci-valid-ai", cache: repos.literatureCache });
}

const STANDARD = {
  "api.crossref.org/works/": ok(CROSSREF),
  "esearch.fcgi": (url: string) => ({ status: 200, body: url.includes("%5Bdoi%5D") ? ESEARCH(["90000002"]) : ESEARCH(["90000001", "90000002"]) }),
  "esummary.fcgi": ok(ESUMMARY),
  "europepmc/webservices/rest/search": ok(EPMC),
  "clinicaltrials.gov/api/v2/studies/": ok(CTGOV_STUDY),
};

describe("conectores", () => {
  it("Crossref: /works/{doi} con mailto; 404 ⇒ null", async () => {
    const r = router({ "api.crossref.org/works/10.5555/synthetic.0001": ok(CROSSREF), "api.crossref.org": () => ({ status: 404, body: {} }) });
    const l = lit(r.fn);
    const rec = (await l.crossrefByDoi("10.5555/synthetic.0001"))!;
    expect(r.calls[0]).toBe("https://api.crossref.org/works/10.5555/synthetic.0001?mailto=dev%40example.org");
    expect(rec).toMatchObject({ journal: "Synthetic Journal of Surgical Pathology", year: 2024, authors: ["Ana Example", "Beto Sample"], doi: "10.5555/synthetic.0001" });
    expect(await l.crossrefByDoi("10.5555/missing")).toBeNull();
  });

  it("PubMed: esearch + esummary con tool/email; filtro de revisiones; DOI→PMID solo si es único", async () => {
    const r = router(STANDARD);
    const l = lit(r.fn);
    const recs = await l.pubmedSearch("PD-L1 AND biopsies", 4, true);
    expect(r.calls[0]!.startsWith("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?")).toBe(true);
    expect(r.calls[0]!.includes("systematic%5Bsb%5D") && r.calls[0]!.includes("tool=sci-valid-ai") && r.calls[0]!.includes("retmode=json")).toBe(true);
    expect(recs[0]).toMatchObject({ pmid: "90000001", year: 2023, doi: "10.5555/rev.1", publicationTypes: ["Systematic Review"], url: "https://pubmed.ncbi.nlm.nih.gov/90000001/" });
    expect(await l.pubmedPmidForDoi("10.5555/synthetic.0001")).toBe("90000002");
  });

  it("Europe PMC: resumen sin etiquetas y PDF de acceso abierto", async () => {
    const l = lit(router(STANDARD).fn);
    const [first] = await l.epmcSearch("PD-L1", 10);
    expect(first!.abstract).toBe("Background Biopsy and resection agreement was high .");
    expect(first!.openAccessPdfUrl).toBe("https://europepmc.org/articles/PMC0000001?pdf=render");
    expect(first!.journal).toBe("Synthetic Reviews");
  });

  it("ClinicalTrials.gov: registro por NCT y detección de NCT en el texto", async () => {
    const l = lit(router(STANDARD).fn);
    expect(await l.trialByNct("NCT01234567")).toMatchObject({ sourceId: "NCT01234567", trialStatus: "COMPLETED", url: "https://clinicaltrials.gov/study/NCT01234567" });
    expect(findNctIds("Registered at ClinicalTrials.gov (NCT01234567); see also NCT01234567 and NCT7654321.")).toEqual(["NCT01234567"]);
  });

  it("caché: la segunda consulta no llama a la API", async () => {
    const r = router(STANDARD);
    const l = lit(r.fn);
    await l.crossrefByDoi("10.5555/synthetic.0001");
    await l.crossrefByDoi("10.5555/synthetic.0001");
    expect(r.calls.length).toBe(1);
  });

  it("ritmo por fuente y reintento en 429", async () => {
    let t = 0;
    const waits: number[] = [];
    let n = 0;
    const f = (async () => new Response("{}", { status: n++ === 0 ? 429 : 200 })) as unknown as typeof fetch;
    const get = createThrottledJson({ fetch: f, userAgent: "x", now: () => t, sleep: async (ms) => void (waits.push(ms), (t += ms)) }, "Test", 350);
    await get("https://x/1");
    await get("https://x/2");
    expect(waits).toEqual([1000, 350]); // espera tras el 429; luego el espaciado mínimo entre llamadas
  });
});

describe("búsqueda de evidencia relacionada", () => {
  const paper = {
    title: { value: "Diagnostic accuracy of PD-L1 immunohistochemistry in lung biopsies", provenance: "PDF_TEXT" as const },
    doi: { value: "10.5555/synthetic.0001", provenance: "PDF_TEXT" as const },
    pmid: { value: null, provenance: "PDF_TEXT" as const },
    fullText: "… registered as NCT01234567 …",
  };

  it("términos clave sin palabras vacías ni de diseño", () => {
    expect(searchTerms("Diagnostic accuracy of PD-L1 immunohistochemistry (clone 22C3) in lung adenocarcinoma biopsies compared with resection specimens")).toEqual(["PD-L1", "immunohistochemistry", "clone", "22C3", "lung", "adenocarcinoma"]);
  });

  it("une PubMed y Europe PMC, excluye el propio artículo, prefiere registros con resumen e incluye el registro del ensayo", async () => {
    const res = await findRelatedEvidence(lit(router(STANDARD).fn), paper);
    expect(res.records.map((r) => r.title)).toEqual(["PD-L1 testing on small biopsies: a systematic review.", "Inter-observer variability of PD-L1 scoring"]);
    expect(res.records[0]!.abstract?.startsWith("Background")).toBe(true); // registro de Europe PMC…
    expect(res.records[0]!.publicationTypes).toEqual(["Systematic Review"]); // …con los tipos de PubMed
    expect(res.registrations.map((r) => r.sourceId)).toEqual(["NCT01234567"]);
    expect(res.errors).toEqual([]);
  });

  it("si una fuente falla, se informa y se sigue con las demás", async () => {
    const res = await findRelatedEvidence(lit(router({ ...STANDARD, "esearch.fcgi": () => ({ status: 500, body: {} }) }).fn), paper);
    expect(res.errors).toEqual(["PubMed"]);
    expect(res.records.length).toBe(2);
  });
});

describe("identificadores", () => {
  it("normaliza DOI, PMID y enlaces", () => {
    expect(normalizeDoi("https://doi.org/10.1128/mBio.01735-25.")).toBe("10.1128/mbio.01735-25");
    expect(normalizePmid("PMID: 00123")).toBe("123");
    expect(normalizePmid("12a")).toBeNull();
    expect(identifierFromUrl("https://pubmed.ncbi.nlm.nih.gov/27933103/")).toEqual({ pmid: "27933103" });
    expect(identifierFromUrl("https://europepmc.org/article/MED/27933103")).toEqual({ pmid: "27933103" });
    expect(identifierFromUrl("https://journals.example.org/doi/full/10.5555/abc.123?x=1")).toEqual({ doi: "10.5555/abc.123" });
    expect(identifierFromUrl("javascript:alert(1)")).toBeNull();
  });
});

async function setupAnalysis(file: string) {
  const repos = createMemoryRepositories();
  const storage = createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-")));
  const user = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
  const bytes = new Uint8Array(readFileSync(path.join(DIR, file)));
  await storage.put("users/u/p.pdf", bytes, "application/pdf");
  const { analysisId } = await repos.analyses.createFromUpload({
    userId: user.id,
    paper: { title: null, doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
    file: { storageKey: "users/u/p.pdf", originalName: "p.pdf", mimeType: "application/pdf", sizeBytes: bytes.length, sha256: "x", pageCount: 1 },
    mode: "DEMO", pipelineVersion: "t", scoringVersion: "t",
    steps: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1 })),
  });
  return { repos, storage, userId: user.id, analysisId };
}

describe("pipeline con literatura", () => {
  it("sin IA: verifica metadatos con Crossref/PubMed y guarda la evidencia relacionada", async () => {
    const { repos, storage, userId, analysisId } = await setupAnalysis("diagnostic-ihc-pathology.pdf");
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: false, literature: lit(router(STANDARD).fn, repos) });
    const full = (await repos.analyses.findWithPaper(analysisId, userId))!;
    expect(full.paper.journal).toBe("Synthetic Journal of Surgical Pathology");
    expect(full.paper.pmid).toBe("90000002");
    expect(full.analysis.extractionSummary?.fields.journal?.provenance).toBe("EXTERNAL_API");
    expect(full.analysis.extractionSummary?.verifiedBy).toEqual(["Crossref", "PubMed"]);
    expect(full.evaluation.references.map((r) => r.relation)).toEqual(["RELATED", "RELATED"]);
    expect(full.evaluation.relevance).toBeNull(); // sin IA no se juzga la consistencia
    const steps = (await repos.analyses.findStatus(analysisId, userId))!.steps;
    expect(steps[0]!.message?.endsWith("Metadata confirmed with Crossref and PubMed.")).toBe(true);
    expect(steps[6]!.message).toBe("2 related record(s) found; consistency not assessed (no AI model).");
  });

  it("con IA: consistencia y relación de cada registro; descarta los no relevantes", async () => {
    const { repos, storage, userId, analysisId } = await setupAnalysis("diagnostic-ihc-pathology.pdf");
    const llm: LLMProvider = {
      id: "mock", model: "m",
      async complete(req) {
        if (req.schemaName !== "relevance_assessment") throw new Error("only relevance is exercised here");
        expect(req.input.includes("<related_evidence>") && req.input.includes("[R2] Inter-observer variability")).toBe(true);
        return {
          model: "m",
          output: {
            novelty: 50, clinicalRelevance: 80, internationalRelevance: 70, practiceChangingPotential: 50, originalityScore: 50, globalImpactScore: 66,
            narrative: "Useful.", consistencyWithEvidence: 85, consistencyNote: "In line with [R1].",
            relations: [{ ref: "R1", relation: "SUPPORTS", note: "Same direction of effect." }, { ref: "R2", relation: "NOT_RELEVANT", note: "Different question." }],
          },
        };
      },
    };
    const skip = async () => ({ status: "SKIPPED" as const });
    await runAnalysis(analysisId, {
      analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm, literature: lit(router(STANDARD).fn, repos),
      handlers: { EXTRACTING_METHODOLOGY: skip, EVALUATING_STATISTICS: skip, DETECTING_BIAS: skip, EVALUATING_CONCLUSIONS: skip },
    });
    const ev = (await repos.analyses.findWithPaper(analysisId, userId))!.evaluation;
    expect(ev.relevance?.dimensions.find((d) => d.key === "consistency")?.score).toBe(85);
    expect(ev.references.map((r) => [r.relation, r.pmid])).toEqual([["SUPPORTS", "90000001"]]);
    expect(ev.references[0]!.note).toBe("Same direction of effect.");
  });

  it("si las APIs no responden, el análisis termina igual y lo dice", async () => {
    const { repos, storage, userId, analysisId } = await setupAnalysis("diagnostic-ihc-pathology.pdf");
    const down = router({ "https://": () => ({ status: 503, body: {} }) });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: false, literature: lit(down.fn, repos) });
    const st = (await repos.analyses.findStatus(analysisId, userId))!;
    expect(st.analysis.status).toBe("COMPLETED");
    expect(st.steps[0]!.message).toBe("Text extracted: 1 page(s), 4 section(s), abstract found. Metadata lookup unavailable right now; extracted values kept.");
    expect(st.steps[6]!.message).toBe("0 related record(s) found; consistency not assessed (no AI model). Unavailable: Europe PMC, PubMed.");
  });
});

describe("POST /api/lookup", () => {
  it("valida, exige sesión y devuelve metadatos con enlace a PDF abierto", async () => {
    const repos = createMemoryRepositories();
    const d = {
      repos, env: getEnv({ NODE_ENV: "test", APP_URL: "http://localhost:3000" }),
      storage: createLocalStorage(mkdtempSync(path.join(tmpdir(), "s-"))), jobs: { enqueue() {} },
      limiters: { login: createMemoryRateLimiter(5, 1e5), register: createMemoryRateLimiter(5, 1e5), upload: createMemoryRateLimiter(5, 1e5), lookup: createMemoryRateLimiter(5, 1e5) },
      inspectPdf: async () => ({ ok: false as const, reason: "corrupt" as const, message: "" }), llmConnected: false,
      literature: lit(router({ ...STANDARD, "europepmc/webservices/rest/search": ok({ resultList: { result: [EPMC.resultList.result[0]] } }) }).fn, repos),
    } satisfies AppDeps;
    const post = (body: unknown, cookie = "") =>
      new Request("http://localhost:3000/api/lookup", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000", cookie }, body: JSON.stringify(body) });
    expect((await lookupHandler(d)(post({ doi: "10.5555/synthetic.0001" }))).status).toBe(401);
    const reg = await registerHandler(d)(post({ name: "Ana Ruiz", email: "a@x.co", password: "patologia2026" }));
    const cookie = reg.headers.get("set-cookie")!.split(";")[0]!;
    expect((await lookupHandler(d)(post({ doi: "not-a-doi" }, cookie))).status).toBe(400);
    const res = await lookupHandler(d)(post({ doi: "https://doi.org/10.5555/synthetic.0001" }, cookie));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ journal: "Synthetic Journal of Surgical Pathology", openAccessPdfUrl: "https://europepmc.org/articles/PMC0000001?pdf=render", sources: ["Crossref", "Europe PMC"] });
  });
});
