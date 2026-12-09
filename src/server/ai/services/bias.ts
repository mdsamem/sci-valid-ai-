import { z } from "zod";
import { CORE_BIAS_DOMAINS } from "@/types/analysis";
import type { BiasItemView, FindingView } from "@/types/view";
import { BASE_RULES } from "../context";
import { arr, enumOf, finding, obj, score, str } from "../schema";
import { runStructured, toFindings, type ServiceContext } from "./run";
import { zFinding, zScore, zText, zTraffic } from "./zod-common";

// BiasDetectionService: 6 dominios generales + sesgos específicos del estudio.

const LABEL: Record<(typeof CORE_BIAS_DOMAINS)[number], string> = {
  selection: "Selection bias",
  measurement: "Measurement bias",
  confounding: "Confounding",
  attrition: "Attrition bias",
  reporting: "Reporting bias",
  publication: "Publication bias",
};

const judgement = enumOf(["GREEN", "AMBER", "RED", "NOT_ASSESSABLE"], "GREEN low risk, AMBER some concerns, RED high risk, NOT_ASSESSABLE");

const schema = obj({
  biasScore: score("Protection against bias (100 = very low risk of bias)"),
  core: arr(obj({ domain: enumOf(CORE_BIAS_DOMAINS), judgement, explanation: str("1-2 sentences") }), "Exactly one entry per core domain"),
  studySpecific: arr(obj({ label: str("Short name of the bias, e.g. 'Spectrum bias', 'Pre-analytical variability'"), judgement, explanation: str("1-2 sentences") }), "0 to 3 biases specific to this design or field"),
  findings: arr(finding, "0 to 3 bias-related findings worth highlighting"),
});

const zJudged = { judgement: zTraffic, explanation: zText(600) };
const zOut = z.object({
  biasScore: zScore,
  core: z
    .array(z.object({ domain: z.enum(CORE_BIAS_DOMAINS), ...zJudged }))
    .refine((xs) => CORE_BIAS_DOMAINS.every((d) => xs.filter((x) => x.domain === d).length === 1), "must contain each core domain exactly once"),
  studySpecific: z.array(z.object({ label: zText(80), ...zJudged })).max(3),
  findings: z.array(zFinding).max(5),
});

const INSTRUCTIONS = `${BASE_RULES}
Task: assess RISK OF BIAS. Core domains: ${CORE_BIAS_DOMAINS.join(", ")}. Publication bias is usually NOT_ASSESSABLE from a single primary study.
Add study-specific biases when relevant to the design or field (e.g. spectrum or verification bias in diagnostic studies; pre-analytical variability, antibody/clone or scoring variability in pathology).`;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "specific";

export async function detectBias(ctx: ServiceContext, input: string) {
  const out = await runStructured(ctx, { purpose: "bias", instructions: INSTRUCTIONS, input, schema, schemaName: "bias_assessment", zod: zOut });
  const items: BiasItemView[] = [
    ...CORE_BIAS_DOMAINS.map((d) => {
      const x = out.core.find((c) => c.domain === d)!;
      return { domain: d, label: LABEL[d], isStudySpecific: false, judgement: x.judgement, explanation: x.explanation, provenance: "LLM" as const };
    }),
    ...out.studySpecific.map((s, i) => ({ domain: `specific-${i + 1}-${slug(s.label)}`, label: s.label, isStudySpecific: true, judgement: s.judgement, explanation: s.explanation, provenance: "LLM" as const })),
  ];
  const { findings, droppedQuotes } = toFindings(out.findings, "bias", ctx.quotes);
  return { score: out.biasScore, items, findings: findings as FindingView[], droppedQuotes };
}
