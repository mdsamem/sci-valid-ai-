import Link from "next/link";
import { ChevronRight, FileText, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader, EmptyState, StatusPill } from "@/components/ui";
import { ModeBadge } from "@/components/report/Provenance";
import { cn } from "@/lib/cn";
import { designLabel, formatDate, scoreTone } from "@/lib/format";
import type { AnalysisSummary } from "@/types/view";

export function StatTile({ label, value, hint, icon, accent = "brand" }: { label: string; value: ReactNode; hint?: string; icon: ReactNode; accent?: "brand" | "ok" | "risk" }) {
  const accentClass = { brand: "bg-brand-50 text-brand-600", ok: "bg-ok-soft text-ok", risk: "bg-risk-soft text-risk" }[accent];
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-ink-muted">{label}</p>
        <span className={cn("rounded-lg p-2", accentClass)} aria-hidden>{icon}</span>
      </div>
      <p className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </Card>
  );
}

function ScoreChip({ score }: { score: number | null }) {
  const tone = scoreTone(score);
  const color = { ok: "text-ok bg-ok-soft", warn: "text-warn bg-warn-soft", risk: "text-risk bg-risk-soft", na: "text-na bg-na-soft" }[tone];
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold", color)}>
      {score ?? "—"}
    </span>
  );
}

export function RecentAnalysesList({ items }: { items: AnalysisSummary[] }) {
  return (
    <Card>
      <CardHeader title="Recent analyses" action={<Link href="/library" className="inline-block py-1.5 text-sm font-medium text-brand-600 hover:underline">View library</Link>} />
      {items.length === 0 ? (
        <EmptyState icon={<FileText className="size-5" />} title="No analyses yet" description="Upload a PDF to get your first SCI·VALID report." />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((a) => {
            const processing = a.status === "PROCESSING" || a.status === "QUEUED";
            const href = processing ? `/analyses/${a.id}/processing` : `/analyses/${a.id}`;
            return (
              <li key={a.id}>
                <Link href={href} className="flex items-center gap-4 px-5 py-3.5 hover:bg-canvas">
                  {processing ? (
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                      <Loader2 className="size-5 animate-spin" aria-label="Processing" />
                    </span>
                  ) : (
                    <ScoreChip score={a.overallScore} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{a.title ?? "Untitled paper"}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                      <span>{designLabel(a.studyDesign)}</span>
                      <span aria-hidden>·</span>
                      <span>{formatDate(a.createdAt)}</span>
                      <ModeBadge mode={a.mode} sample={a.isSample} />
                      {a.criticalConcerns > 0 && <StatusPill tone="risk" label={`${a.criticalConcerns} critical`} />}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
