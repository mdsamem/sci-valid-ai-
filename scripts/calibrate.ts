// Calibración: ejecuta el pipeline real (IA + literatura) en memoria sobre
// calibration/cases.csv y compara con el juicio experto. Ver calibration/README.md.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createOpenAIProvider } from "@/server/ai/providers/openai";
import { agreement, confusionMatrix, interpretKappa, LEVELS, levelFromEvidence, meanAbsoluteError, type Level } from "@/server/calibration/stats";
import { getEnv, llmIsReal } from "@/server/config/env";
import { createLiterature } from "@/server/literature/service";
import { extractPdfText } from "@/server/pdf/extract";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { ANALYSIS_STEPS, SCORE_DIMENSIONS } from "@/types/analysis";

const DIR = path.resolve("calibration");

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(head!.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function main() {
  const env = getEnv();
  if (!llmIsReal(env) || env.LLM_PROVIDER !== "openai") throw new Error("Calibration needs LLM_PROVIDER=openai and OPENAI_API_KEY.");
  const cases = parseCsv(readFileSync(path.join(DIR, "cases.csv"), "utf8"));
  const bad = cases.filter((c) => !LEVELS.includes(c.expert_level as Level));
  if (bad.length) throw new Error(`Invalid expert_level in: ${bad.map((b) => b.file).join(", ")}`);

  const repos = createMemoryRepositories();
  const storage = createLocalStorage(mkdtempSync(path.join(tmpdir(), "calib-")));
  const llm = createOpenAIProvider({ apiKey: env.OPENAI_API_KEY!, model: env.LLM_MODEL ?? "gpt-6.2-sol" });
  const literature = env.LITERATURE_ENABLED === "true" ? createLiterature({ contactEmail: env.CONTACT_EMAIL, ncbiApiKey: env.NCBI_API_KEY, ncbiTool: env.NCBI_TOOL, cache: repos.literatureCache }) : undefined;
  const user = await repos.users.create({ name: "Calibration", email: "calibration@local", passwordHash: "x", institution: null });

  const results = [];
  for (const [i, c] of cases.entries()) {
    process.stdout.write(`[${i + 1}/${cases.length}] ${c.file} … `);
    const bytes = new Uint8Array(readFileSync(path.join(DIR, c.file!)));
    const key = `cal/${i}.pdf`;
    await storage.put(key, bytes, "application/pdf");
    const { analysisId } = await repos.analyses.createFromUpload({
      userId: user.id,
      paper: { title: null, doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
      file: { storageKey: key, originalName: c.file!, mimeType: "application/pdf", sizeBytes: bytes.length, sha256: String(i), pageCount: null },
      mode: "REAL", pipelineVersion: "calibration", scoringVersion: "calibration",
      steps: ANALYSIS_STEPS.map((s, j) => ({ key: s.key, order: j + 1 })),
    });
    await runAnalysis(analysisId, { analyses: repos.analyses, storage, extractText: extractPdfText, llmConnected: true, llm, literature, log: console.error });
    const full = (await repos.analyses.findWithPaper(analysisId, user.id))!;
    const level = levelFromEvidence(full.analysis.evidenceLevel);
    console.log(full.analysis.status, level ?? "—", full.analysis.overallScore ?? "—");
    results.push({ c, full, level });
  }

  const scored = results.filter((r) => r.level);
  const ag = agreement(scored.map((r) => r.c.expert_level as Level), scored.map((r) => r.level!));
  const withScores = scored.filter((r) => r.c.expert_score && r.full.analysis.overallScore != null);
  const mae = meanAbsoluteError(withScores.map((r) => Number(r.c.expert_score)), withScores.map((r) => r.full.analysis.overallScore!));
  const cm = confusionMatrix(scored.map((r) => r.c.expert_level as Level), scored.map((r) => r.level!));

  writeFileSync(
    path.join(DIR, "results.csv"),
    [
      ["file", "expert_level", "system_level", "expert_score", "system_score", "design", "critical_concerns", ...SCORE_DIMENSIONS, "status", "notes"].join(","),
      ...results.map((r) =>
        [r.c.file, r.c.expert_level, r.level ?? "", r.c.expert_score, r.full.analysis.overallScore ?? "", r.full.paper.studyType, r.full.evaluation.findings.filter((f) => f.type === "CRITICAL_CONCERN").length, ...SCORE_DIMENSIONS.map((d) => r.full.analysis.scores[d] ?? ""), r.full.analysis.status, r.c.notes].map(csv).join(","),
      ),
    ].join("\n"),
  );

  const far = scored.filter((r) => Math.abs(LEVELS.indexOf(r.c.expert_level as Level) - LEVELS.indexOf(r.level!)) >= 2);
  const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);
  writeFileSync(
    path.join(DIR, "report.md"),
    `# Calibration report

Model: ${llm.model} · ${new Date().toISOString().slice(0, 10)} · ${results.length} papers (${scored.length} with a system level)

| Metric | Value |
|---|---|
| Quadratic weighted kappa | ${ag.kappa?.toFixed(3) ?? "—"} (${interpretKappa(ag.kappa)}) |
| Exact agreement | ${pct(ag.exact)} |
| Agreement within one level | ${pct(ag.withinOne)} |
| Mean absolute score difference | ${mae == null ? "—" : mae.toFixed(1)} |

## Confusion matrix (rows: expert · columns: SCI·VALID)

| | ${LEVELS.join(" | ")} |
|---|${LEVELS.map(() => "---").join("|")}|
${LEVELS.map((l, i) => `| **${l}** | ${cm[i]!.join(" | ")} |`).join("\n")}

## Disagreements of two or more levels
${far.length ? far.map((r) => `- **${r.c.file}**: expert ${r.c.expert_level}, system ${r.level} (score ${r.full.analysis.overallScore ?? "—"}, ${r.full.paper.studyType}). Expert notes: ${r.c.notes || "—"}`).join("\n") : "None."}
`,
  );
  console.log(`\nKappa ${ag.kappa?.toFixed(3) ?? "—"} (${interpretKappa(ag.kappa)}) · exact ${pct(ag.exact)} · ±1 ${pct(ag.withinOne)}\nWritten calibration/results.csv and calibration/report.md`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
