import { ShieldCheck } from "lucide-react";
import { StatusPill } from "@/components/ui";
import type { Tone } from "@/lib/format";
import type { ConfidenceLevel } from "@/types/analysis";
import type { TrustView } from "@/types/view";

const LEVEL: Record<ConfidenceLevel, { label: string; tone: Tone }> = {
  HIGH: { label: "High confidence", tone: "ok" },
  MODERATE: { label: "Moderate confidence", tone: "warn" },
  LOW: { label: "Low confidence", tone: "risk" },
  VERY_LOW: { label: "Very low confidence", tone: "risk" },
};

export function TrustCard({ trust }: { trust: TrustView }) {
  const level = trust.level ? LEVEL[trust.level] : { label: "Not assessable", tone: "na" as Tone };
  const rows = [
    { k: "Main strength", v: trust.mainStrength },
    { k: "Main limitation", v: trust.mainLimitation },
    { k: "Main risk of bias", v: trust.mainBiasRisk },
    {
      k: "Are conclusions justified?",
      v: trust.conclusionsNote ?? (trust.conclusionsJustified == null ? null : trust.conclusionsJustified ? "Yes" : "No"),
    },
  ];
  return (
    <section aria-labelledby="trust-title" className="overflow-hidden rounded-[var(--radius-card)] border border-brand-200 bg-gradient-to-br from-brand-900 to-brand-700 text-white shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h2 id="trust-title" className="flex items-center gap-2 font-display text-lg font-semibold">
          <ShieldCheck className="size-5 text-brand-200" aria-hidden /> Can I Trust This Paper?
        </h2>
        <span className="rounded-full bg-white px-1 py-0.5"><StatusPill tone={level.tone} label={level.label} /></span>
      </div>
      <dl className="grid gap-px p-5 sm:grid-cols-2">
        {rows.map(({ k, v }) => (
          <div key={k} className="rounded-lg bg-white/[0.06] p-3">
            <dt className="text-xs uppercase tracking-[0.06em] text-brand-200">{k}</dt>
            <dd className="mt-1 text-sm leading-relaxed">{v ?? <span className="text-brand-200">Not assessable</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
