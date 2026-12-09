// ReportService (1/2): modelo del informe exportable, independiente del formato.
// Las 12 secciones del brief. Lo no evaluado se dice ("Not assessed"); nada se rellena.

import { CLAIM_LABEL, designLabel, formatDate } from "@/lib/format";
import { DIMENSION_LABELS } from "./labels";
import type { AnalysisView, FindingView } from "@/types/view";
import type { TrafficLight } from "@/types/analysis";

export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "note"; text: string }
  | { kind: "kv"; rows: [string, string][] }
  | { kind: "list"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][]; widths: number[] };

export interface ReportSection {
  number: number;
  title: string;
  blocks: Block[];
}

export interface ReportModel {
  title: string;
  subtitle: string;
  banner: { kind: "sample" | "no_ai" | "ai"; text: string };
  generatedAt: string;
  sections: ReportSection[];
  disclaimer: string;
}

const NOT_ASSESSED: Block = { kind: "note", text: "Not assessed in this analysis." };
const TRAFFIC: Record<TrafficLight, string> = { GREEN: "Adequate / low risk", AMBER: "Some concerns", RED: "Problem / high risk", NOT_ASSESSABLE: "Not assessable" };
const score = (n: number | null) => (n == null ? "Not assessable" : `${n}/100`);
const findingLine = (f: FindingView) =>
  `${f.title}${f.description ? ` ${f.description}` : ""}${f.evidenceQuote ? ` — “${f.evidenceQuote}”${f.pageNumber ? ` (p. ${f.pageNumber})` : ""}` : ""}`;
const byCategory = (a: AnalysisView, c: string) => a.findings.filter((f) => f.category === c || (!f.category && c === "methodology"));

export function buildReportModel(a: AnalysisView, now = new Date()): ReportModel {
  const p = a.paper;
  const banner: ReportModel["banner"] = a.isSample
    ? { kind: "sample", text: "DEMO DATA — sample record, not a scientific assessment of any real paper." }
    : a.mode === "REAL"
      ? { kind: "ai", text: "AI-assisted appraisal. Verify key points against the paper before acting on them." }
      : { kind: "no_ai", text: "No AI model was connected: the paper was read and classified, but not appraised. Nothing has been simulated." };

  const c = a.classification;
  const sections: ReportSection[] = [
    {
      number: 1,
      title: "Article information",
      blocks: [
        {
          kind: "kv",
          rows: [
            ["Title", p.title ?? "Not found"],
            ["Authors", p.authors.length ? p.authors.join(", ") : "Not found"],
            ["Journal", p.journal ?? "Not found"],
            ["Year", p.year ? String(p.year) : "Not found"],
            ["DOI", p.doi ?? "Not found"],
            ["PMID", p.pmid ?? "Not found"],
            ["Specialty", p.specialty ?? "Not identified"],
            ["Analyzed", formatDate(a.createdAt)],
            ...(a.extraction?.verifiedBy?.length ? ([["Metadata verified with", a.extraction.verifiedBy.join(", ")]] as [string, string][]) : []),
          ],
        },
      ],
    },
    {
      number: 2,
      title: "Study design",
      blocks: c
        ? [
            { kind: "kv", rows: [["Design", designLabel(c.design)], ["Confidence", c.confidence.replace("_", " ").toLowerCase()], ["Reporting guidelines", c.reportingGuidelines.join(", ") || "—"]] },
            ...(c.evidence.length ? [{ kind: "list" as const, items: c.evidence.map((e) => `“${e.quote}” (${e.location}${e.page ? `, p. ${e.page}` : ""})`) }] : []),
            { kind: "note", text: "Rule-based classification from indicator phrases; references excluded." },
          ]
        : [{ kind: "kv", rows: [["Design", designLabel(p.studyDesign)]] }],
    },
    {
      number: 3,
      title: "Methodology",
      blocks:
        a.scores.methodology == null && byCategory(a, "methodology").length === 0
          ? [NOT_ASSESSED]
          : [
              { kind: "kv", rows: [["Methodology", score(a.scores.methodology)], ["Internal validity", score(a.scores.internalValidity)], ["External validity", score(a.scores.externalValidity)]] },
              ...(byCategory(a, "methodology").length ? [{ kind: "list" as const, items: byCategory(a, "methodology").map(findingLine) }] : []),
            ],
    },
    {
      number: 4,
      title: "Statistical audit",
      blocks: a.statistics.length
        ? [
            { kind: "kv", rows: [["Statistical validity", score(a.scores.statistics)]] },
            { kind: "table", head: ["Item", "Reported", "Assessment", "Explanation"], widths: [0.2, 0.25, 0.15, 0.4], rows: a.statistics.map((s) => [s.label, s.reported ?? "Not reported", TRAFFIC[s.assessment], s.explanation]) },
          ]
        : [NOT_ASSESSED],
    },
    {
      number: 5,
      title: "Bias assessment",
      blocks: a.bias.length
        ? [
            { kind: "kv", rows: [["Protection against bias", score(a.scores.bias)]] },
            { kind: "table", head: ["Domain", "Judgement", "Explanation"], widths: [0.25, 0.2, 0.55], rows: a.bias.map((b) => [b.label, TRAFFIC[b.judgement], b.explanation]) },
          ]
        : [NOT_ASSESSED],
    },
    {
      number: 6,
      title: "Claims vs evidence",
      blocks: a.claims.length
        ? [{ kind: "table", head: ["Authors claim", "Evidence found", "Assessment"], widths: [0.38, 0.38, 0.24], rows: a.claims.map((x) => [x.claim, x.evidence ?? "No supporting data found", `${CLAIM_LABEL[x.assessment].label}. ${x.rationale}`]) }]
        : [NOT_ASSESSED],
    },
    {
      number: 7,
      title: "Pathology review",
      blocks: a.specialtyReview
        ? a.specialtyReview.sections.map((s) => ({
            kind: "table" as const,
            head: [s.title, "Reported", "Status"],
            widths: [0.3, 0.5, 0.2],
            rows: s.fields.map((f) => [f.label, f.reported ?? "—", f.assessment.replace("_", " ").toLowerCase()]),
          }))
        : [{ kind: "note", text: p.specialty ? "Not assessed in this analysis." : "Not applicable: the paper was not identified as anatomic pathology." }],
    },
    {
      number: 8,
      title: "Global relevance",
      blocks: a.relevance
        ? [
            { kind: "kv", rows: [["Global impact", score(a.relevance.globalImpactScore)], ...a.relevance.dimensions.map((d) => [d.label, score(d.score)] as [string, string])] },
            ...(a.relevance.narrative ? [{ kind: "paragraph" as const, text: a.relevance.narrative }] : []),
          ]
        : [NOT_ASSESSED],
    },
    {
      number: 9,
      title: "Overall score",
      blocks: [
        { kind: "kv", rows: [["Overall score", score(a.overallScore)], ["Evidence level", a.evidenceLevel ?? "Not enough data"], ...Object.entries(DIMENSION_LABELS).map(([k, l]) => [l, score(a.scores[k as keyof typeof a.scores])] as [string, string])] },
        { kind: "note", text: "Internal SCI·VALID scale (deterministic combination of the dimensions, limited by study design). Not a formal GRADE rating." },
      ],
    },
    {
      number: 10,
      title: "Final assessment",
      blocks: a.trust.mainStrength || a.trust.conclusionsNote
        ? [
            {
              kind: "kv",
              rows: [
                ["Can I trust this paper?", a.trust.level ? `${a.trust.level.replace("_", " ").toLowerCase()} confidence` : "Not assessable"],
                ["Main strength", a.trust.mainStrength ?? "—"],
                ["Main limitation", a.trust.mainLimitation ?? "—"],
                ["Main risk of bias", a.trust.mainBiasRisk ?? "—"],
                ["Are conclusions justified?", a.trust.conclusionsNote ?? (a.trust.conclusionsJustified == null ? "—" : a.trust.conclusionsJustified ? "Yes" : "No")],
              ],
            },
          ]
        : [NOT_ASSESSED],
    },
    {
      number: 11,
      title: "Limitations",
      blocks: [
        ...(a.findings.some((f) => f.type !== "STRENGTH")
          ? [{ kind: "list" as const, items: a.findings.filter((f) => f.type !== "STRENGTH").map((f) => `${f.type === "CRITICAL_CONCERN" ? "[Critical] " : ""}${findingLine(f)}`) }]
          : [{ kind: "note" as const, text: "No limitations were recorded for the paper." }]),
        { kind: "paragraph", text: `Limitations of this appraisal: ${banner.text} Quotes are checked against the PDF text; scores are on an internal scale.` },
      ],
    },
    {
      number: 12,
      title: "References",
      blocks: a.references.length
        ? [{ kind: "list", items: a.references.map((r) => `${r.relation ? `[${r.relation.toLowerCase()}] ` : ""}${r.citation}${r.doi ? ` https://doi.org/${r.doi}` : r.url ? ` ${r.url}` : ""}${r.note ? ` — ${r.note}` : ""}`) }]
        : [{ kind: "note", text: "No external references were retrieved." }],
    },
  ];

  return {
    title: p.title ?? "Untitled paper",
    subtitle: "SCI·VALID REPORT — AI-assisted critical appraisal of scientific evidence",
    banner,
    generatedAt: now.toISOString(),
    sections,
    disclaimer: "Decision support only. It does not replace expert critical appraisal.",
  };
}
