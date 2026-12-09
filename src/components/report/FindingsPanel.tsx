import { AlertOctagon, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { FindingType } from "@/types/analysis";
import type { FindingView } from "@/types/view";
import { NotAssessed } from "./DetailSections";
import { ProvenanceTag } from "./Provenance";

const GROUPS: { type: FindingType; title: string; icon: typeof CheckCircle2; color: string; dot: string }[] = [
  { type: "STRENGTH", title: "Strengths", icon: CheckCircle2, color: "text-ok", dot: "bg-ok" },
  { type: "LIMITATION", title: "Important limitations", icon: AlertTriangle, color: "text-warn", dot: "bg-warn" },
  { type: "CRITICAL_CONCERN", title: "Critical concerns", icon: AlertOctagon, color: "text-risk", dot: "bg-risk" },
];

export function FindingsPanel({ findings }: { findings: FindingView[] }) {
  return (
    <Card>
      <CardHeader title="Key Findings" description="Each finding links to the passage of the paper that supports it." />
      {findings.length === 0 ? <NotAssessed /> : <div className="grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
        {GROUPS.map(({ type, title, icon: Icon, color, dot }) => {
          const items = findings.filter((f) => f.type === type);
          return (
            <div key={type} className="p-5">
              <h3 className={cn("mb-3 flex items-center gap-2 text-sm font-semibold", color)}>
                <Icon className="size-4" aria-hidden /> {title}
                <span className="ml-auto rounded-full bg-canvas px-2 text-xs text-ink-muted">{items.length}</span>
              </h3>
              {items.length === 0 ? (
                <p className="text-sm text-ink-muted">None identified.</p>
              ) : (
                <ul className="space-y-3">
                  {items.map((f) => (
                    <li key={f.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none gap-2 text-sm text-ink [&::-webkit-details-marker]:hidden">
                          <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", dot)} aria-hidden />
                          <span className="font-medium group-open:text-brand-700">{f.title}</span>
                        </summary>
                        <div className="mt-2 space-y-2 pl-3.5 text-sm text-ink-muted">
                          <p>{f.description}</p>
                          {f.evidenceQuote && (
                            <blockquote className="border-l-2 border-brand-200 pl-3 italic">
                              “{f.evidenceQuote}”{f.pageNumber != null && <span className="not-italic"> — p. {f.pageNumber}</span>}
                            </blockquote>
                          )}
                          <ProvenanceTag provenance={f.provenance} />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>}
    </Card>
  );
}
