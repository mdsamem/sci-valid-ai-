import { z } from "zod";
import type { FindingView } from "@/types/view";
import { BASE_RULES } from "../context";
import { arr, finding, obj, score, str } from "../schema";
import { runStructured, toFindings, type ServiceContext } from "./run";
import { zFinding, zScore, zText } from "./zod-common";

// MethodologyService: diseño, validez interna y externa.

const schema = obj({
  methodologyScore: score("Overall methodological quality for this study design"),
  internalValidityScore: score("Internal validity"),
  externalValidityScore: score("External validity / generalisability"),
  rationale: str("2-4 sentences justifying the three scores"),
  findings: arr(finding, "3 to 8 findings about methodology: strengths, important limitations and critical concerns"),
});

const zOut = z.object({
  methodologyScore: zScore,
  internalValidityScore: zScore,
  externalValidityScore: zScore,
  rationale: zText(1200),
  findings: z.array(zFinding).max(10),
});

const INSTRUCTIONS = `${BASE_RULES}
Task: appraise the METHODOLOGY of the paper, using the criteria of the reporting guideline and risk-of-bias tool that fit its design (e.g. CONSORT/RoB 2, STROBE/ROBINS-I, STARD/QUADAS-2, TRIPOD/PROBAST, REMARK, PRISMA/AMSTAR 2, CARE).
Consider: research question, design appropriateness, population and setting, eligibility, sampling, sample size justification, comparators, outcome definition, measurement, blinding, follow-up, validation.
Scores are on an internal 0-100 scale where 100 means no meaningful weaknesses for this design. A case report cannot reach high external validity.`;

export async function appraiseMethodology(ctx: ServiceContext, input: string) {
  const out = await runStructured(ctx, { purpose: "methodology", instructions: INSTRUCTIONS, input, schema, schemaName: "methodology_appraisal", zod: zOut });
  const { findings, droppedQuotes } = toFindings(out.findings, "methodology", ctx.quotes);
  return {
    scores: { methodology: out.methodologyScore, internalValidity: out.internalValidityScore, externalValidity: out.externalValidityScore },
    findings: findings as FindingView[],
    droppedQuotes,
  };
}
