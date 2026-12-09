import { Card, CardBody, ProgressBar } from "@/components/ui";
import { scoreTone } from "@/lib/format";
import type { DimensionScores, ScoreDimension } from "@/types/analysis";

export const DIMENSION_META: Record<ScoreDimension, { label: string; hint?: string }> = {
  methodology: { label: "Methodology" },
  statistics: { label: "Statistical validity" },
  bias: { label: "Risk of bias", hint: "Higher = lower risk" },
  internalValidity: { label: "Internal validity" },
  externalValidity: { label: "External validity" },
  originality: { label: "Originality" },
  clinicalRelevance: { label: "Clinical relevance" },
  globalRelevance: { label: "Global relevance" },
};

export function SubscoreCard({ dimension, score }: { dimension: ScoreDimension; score: number | null }) {
  const { label, hint } = DIMENSION_META[dimension];
  return (
    <Card>
      <CardBody className="space-y-3 px-4 sm:px-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
          <h3 className="text-[13px] font-medium leading-tight text-ink sm:text-sm">{label}</h3>
          <span className="font-display text-lg font-semibold text-ink">
            {score ?? "—"}
            <span className="text-xs font-normal text-ink-muted">{score == null ? "" : "/100"}</span>
          </span>
        </div>
        <ProgressBar value={score} tone={scoreTone(score)} label={label} />
        {(score == null || hint) && <p className="text-xs text-ink-muted">{score == null ? "Not assessable" : hint}</p>}
      </CardBody>
    </Card>
  );
}

export function SubscoreGrid({ scores }: { scores: DimensionScores }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {(Object.keys(DIMENSION_META) as ScoreDimension[]).map((d) => (
        <SubscoreCard key={d} dimension={d} score={scores[d]} />
      ))}
    </div>
  );
}
