import { FlaskConical, Info } from "lucide-react";
import { Badge } from "@/components/ui";
import { PROVENANCE_LABEL } from "@/lib/format";
import type { AnalysisMode, DataProvenance } from "@/types/analysis";

/** Origen de un dato. El `title` da la explicación al pasar el cursor; el texto es visible siempre. */
export function ProvenanceTag({ provenance }: { provenance: DataProvenance }) {
  const { label, hint } = PROVENANCE_LABEL[provenance];
  return (
    <Badge tone={provenance === "DEMO_FIXTURE" ? "demo" : "neutral"} title={hint}>
      {label}
    </Badge>
  );
}

/** REAL = modelo conectado. DEMO con datos de ejemplo = "Demo data". DEMO sin ejemplo = artículo real sin IA. */
export function ModeBadge({ mode, sample }: { mode: AnalysisMode; sample: boolean }) {
  if (mode === "REAL") return <Badge tone="brand">Real analysis</Badge>;
  return sample ? (
    <Badge tone="demo"><FlaskConical className="size-3.5" aria-hidden /> Demo data</Badge>
  ) : (
    <Badge tone="na" title="Analyzed without an AI model: only extraction and classification">No AI model</Badge>
  );
}

/** Obligatorio en toda vista que muestre datos DEMO. */
export function DemoBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div role="note" className="mb-6 flex gap-3 rounded-xl border border-demo/25 bg-demo-soft px-4 py-3 text-sm text-demo">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <strong className="font-semibold">Demo data — not a scientific assessment.</strong>{" "}
        {children ?? "These values are sample fixtures used to preview the interface. They do not describe any real paper."}
      </p>
    </div>
  );
}
