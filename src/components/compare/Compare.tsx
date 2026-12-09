import { Award, GitCompareArrows } from "lucide-react";
import { Card, CardBody, CardHeader, StatusPill } from "@/components/ui";
import { COMPARE_ROWS, type ComparisonVerdict } from "@/lib/compare";
import { designLabel } from "@/lib/format";
import type { AnalysisSummary } from "@/types/view";

/** Colores de serie: no usan el semáforo ni el violeta DEMO. */
export const SERIES = ["#173f6e", "#3d86d6", "#0f8b8d", "#6f7d90"] as const;
export const seriesLetter = (i: number) => String.fromCharCode(65 + i);

function value(a: AnalysisSummary, key: (typeof COMPARE_ROWS)[number]["key"]) {
  return key === "overall" ? a.overallScore : a.scores[key];
}

export function ComparisonLegend({ items }: { items: AnalysisSummary[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {items.map((a, i) => (
        <li key={a.id} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-md text-xs font-bold text-white" style={{ background: SERIES[i] }}>
            {seriesLetter(i)}
          </span>
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-medium text-ink">{a.title ?? "Untitled paper"}</p>
            <p className="text-xs text-ink-muted">{designLabel(a.studyDesign)} · {a.evidenceLevel ?? "No evidence level"}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ComparisonBars({ items }: { items: AnalysisSummary[] }) {
  return (
    <Card>
      <CardHeader icon={<GitCompareArrows className="size-5" />} title="Scores side by side" description="0–100 · higher is better on every row." />
      <CardBody className="space-y-5">
        {COMPARE_ROWS.map((row) => {
          const vals = items.map((a) => value(a, row.key));
          const max = Math.max(...vals.map((v) => v ?? -1));
          return (
            <div key={row.key}>
              <p className="mb-2 text-sm font-medium text-ink">{row.label}</p>
              <ul className="space-y-1.5">
                {items.map((a, i) => {
                  const v = vals[i] ?? null;
                  return (
                    <li key={a.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_2.5rem] items-center gap-2">
                      <span className="text-xs font-bold" style={{ color: SERIES[i] }} aria-hidden>{seriesLetter(i)}</span>
                      <div className="h-3 rounded-full bg-canvas" role="meter" aria-label={`${row.label}, paper ${seriesLetter(i)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v ?? undefined} aria-valuetext={v == null ? "Not assessable" : `${v}`}>
                        {v != null && <div className="h-full rounded-full" style={{ width: `${v}%`, background: SERIES[i] }} />}
                      </div>
                      <span className={`text-right text-sm tabular-nums ${v != null && v === max && items.length > 1 ? "font-semibold text-ink" : "text-ink-muted"}`}>{v ?? "—"}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}

export function ComparisonVerdictCard({ items, verdict }: { items: AnalysisSummary[]; verdict: ComparisonVerdict }) {
  const idx = items.findIndex((a) => a.id === verdict.winnerId);
  return (
    <Card className="border-brand-200">
      <CardBody className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <Award className="size-5 text-brand-600" aria-hidden /> Highest methodological quality
        </h2>
        {idx >= 0 ? (
          <p className="flex items-center gap-2 text-sm">
            <span className="grid size-6 place-items-center rounded-md text-xs font-bold text-white" style={{ background: SERIES[idx] }}>{seriesLetter(idx)}</span>
            <span className="font-medium text-ink">{items[idx]!.title}</span>
          </p>
        ) : (
          <StatusPill tone="na" label="No clear winner" />
        )}
        <p className="text-sm leading-relaxed text-ink-muted">{verdict.explanation}</p>
        <p className="text-xs text-ink-muted">
          Methodological quality = mean of methodology, statistical validity, protection against bias and internal validity. Relevance does not count toward it.
        </p>
      </CardBody>
    </Card>
  );
}
