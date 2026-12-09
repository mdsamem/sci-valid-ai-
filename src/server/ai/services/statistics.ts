import { z } from "zod";
import { STAT_LABEL } from "@/lib/format";
import { STATISTICAL_ITEM_KEYS } from "@/types/analysis";
import type { FindingView, StatItemView } from "@/types/view";
import { BASE_RULES } from "../context";
import { arr, enumOf, finding, nullable, obj, score, str } from "../schema";
import { runStructured, toFindings, type ServiceContext } from "./run";
import { zFinding, zScore, zText, zTraffic } from "./zod-common";

// StatisticalAuditService: los 10 elementos de la auditoría estadística.

const item = obj({
  key: enumOf(STATISTICAL_ITEM_KEYS),
  reported: nullable(str("What the paper reports for this item, briefly (numbers allowed only if they appear in the paper); null if not reported")),
  assessment: enumOf(["GREEN", "AMBER", "RED", "NOT_ASSESSABLE"], "GREEN adequate, AMBER some concerns, RED problem, NOT_ASSESSABLE not applicable or not reported"),
  explanation: str("1-2 sentences"),
});

const schema = obj({
  statisticsScore: score("Overall statistical validity"),
  items: arr(item, "Exactly one entry for each of the 10 keys"),
  findings: arr(finding, "0 to 4 statistical findings worth highlighting"),
});

const zOut = z.object({
  statisticsScore: zScore,
  items: z
    .array(z.object({ key: z.enum(STATISTICAL_ITEM_KEYS), reported: z.string().max(400).nullable(), assessment: zTraffic, explanation: zText(600) }))
    .refine((xs) => STATISTICAL_ITEM_KEYS.every((k) => xs.filter((x) => x.key === k).length === 1), "must contain each of the 10 keys exactly once"),
  findings: z.array(zFinding).max(6),
});

const INSTRUCTIONS = `${BASE_RULES}
Task: audit the STATISTICS of the paper. Assess each of these items: ${STATISTICAL_ITEM_KEYS.map((k) => `${k} (${STAT_LABEL[k]})`).join("; ")}.
For overfitting, consider events per candidate predictor, shrinkage and validation. For multiple comparisons, consider correction or pre-specification. Missing data: amount and handling.
Use RED only for clear problems, AMBER for partial or unclear reporting.`;

export async function auditStatistics(ctx: ServiceContext, input: string) {
  const out = await runStructured(ctx, { purpose: "statistics", instructions: INSTRUCTIONS, input, schema, schemaName: "statistical_audit", zod: zOut });
  const items: StatItemView[] = STATISTICAL_ITEM_KEYS.map((k) => {
    const i = out.items.find((x) => x.key === k)!;
    return { key: k, label: STAT_LABEL[k], reported: i.reported, assessment: i.assessment, explanation: i.explanation, provenance: "LLM" };
  });
  const { findings, droppedQuotes } = toFindings(out.findings, "statistics", ctx.quotes);
  return { score: out.statisticsScore, items, findings: findings as FindingView[], droppedQuotes };
}
