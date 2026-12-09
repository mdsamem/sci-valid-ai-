import { z } from "zod";
import type { ClaimView, FindingView, TrustView } from "@/types/view";
import { BASE_RULES } from "../context";
import { arr, enumOf, finding, nullable, obj, str } from "../schema";
import { runStructured, toFindings, type ServiceContext } from "./run";
import { zFinding, zText } from "./zod-common";

// ConclusionsService: Claims vs Evidence y "Can I trust this paper?".

const schema = obj({
  claims: arr(
    obj({
      claim: str("A main claim of the authors, paraphrased faithfully in one sentence"),
      claimQuote: nullable(str("Verbatim sentence from the paper where the claim is made")),
      evidence: nullable(str("The data in the paper that supports or fails to support it; null if none")),
      assessment: enumOf(["SUPPORTED", "PARTIALLY_SUPPORTED", "NOT_SUPPORTED", "NOT_ASSESSABLE"]),
      rationale: str("1-2 sentences"),
    }),
    "3 to 6 main claims, prioritising those in the abstract and conclusions",
  ),
  conclusionsJustified: enumOf(["YES", "PARTIALLY", "NO", "NOT_ASSESSABLE"]),
  conclusionsNote: str("One sentence explaining the verdict on the conclusions"),
  mainStrength: str("The single most important strength, one sentence"),
  mainLimitation: str("The single most important limitation, one sentence"),
  mainBiasRisk: str("The single most important risk of bias, one sentence"),
  findings: arr(finding, "0 to 3 findings about over-interpretation, spin or unjustified conclusions"),
});

const zOut = z.object({
  claims: z
    .array(
      z.object({
        claim: zText(400),
        claimQuote: z.string().max(400).nullable(),
        evidence: z.string().max(600).nullable(),
        assessment: z.enum(["SUPPORTED", "PARTIALLY_SUPPORTED", "NOT_SUPPORTED", "NOT_ASSESSABLE"]),
        rationale: zText(600),
      }),
    )
    .min(1)
    .max(8),
  conclusionsJustified: z.enum(["YES", "PARTIALLY", "NO", "NOT_ASSESSABLE"]),
  conclusionsNote: zText(400),
  mainStrength: zText(300),
  mainLimitation: zText(300),
  mainBiasRisk: zText(300),
  findings: z.array(zFinding).max(5),
});

const INSTRUCTIONS = `${BASE_RULES}
Task: compare what the authors CLAIM with the EVIDENCE they present. Check whether conclusions follow from the results (effect sizes, precision, design limitations), and look for spin, causal language from observational data, or generalisation beyond the population studied.`;

export async function evaluateConclusions(ctx: ServiceContext, input: string) {
  const out = await runStructured(ctx, { purpose: "conclusions", instructions: INSTRUCTIONS, input, schema, schemaName: "claims_vs_evidence", zod: zOut });
  const claims: ClaimView[] = out.claims.map((c, i) => ({
    id: `claim-${i + 1}`,
    claim: c.claim,
    evidence: c.evidence,
    assessment: c.assessment,
    rationale: c.rationale,
    provenance: "LLM",
  }));
  const trust: Omit<TrustView, "level"> = {
    mainStrength: out.mainStrength,
    mainLimitation: out.mainLimitation,
    mainBiasRisk: out.mainBiasRisk,
    conclusionsJustified: out.conclusionsJustified === "YES" ? true : out.conclusionsJustified === "NO" ? false : null,
    conclusionsNote: `${out.conclusionsJustified === "PARTIALLY" ? "Partially: " : ""}${out.conclusionsNote}`,
  };
  const { findings, droppedQuotes } = toFindings(out.findings, "conclusions", ctx.quotes);
  return { claims, trust, findings: findings as FindingView[], droppedQuotes };
}
