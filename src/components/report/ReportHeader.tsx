import { Badge } from "@/components/ui";
import { ExportMenu } from "./ExportMenu";
import { designLabel, formatDate } from "@/lib/format";
import type { AnalysisView } from "@/types/view";
import { ModeBadge } from "./Provenance";

export function ReportHeader({ analysis }: { analysis: AnalysisView }) {
  const { paper } = analysis;
  const meta = [paper.journal, paper.year, paper.authors.length ? paper.authors.join(", ") : null].filter(Boolean);
  return (
    <div className="mb-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.1em] text-brand-600">SCI·VALID Report</p>
        <h1 className="font-display text-xl font-semibold leading-snug text-ink sm:text-2xl">{paper.title ?? "Untitled paper"}</h1>
        {meta.length > 0 && <p className="mt-1 text-sm text-ink-muted">{meta.join(" · ")}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <ModeBadge mode={analysis.mode} sample={analysis.isSample} />
          <Badge tone="brand">{designLabel(paper.studyDesign)}</Badge>
          {paper.specialty && <Badge>{paper.specialty}</Badge>}
          {paper.doi && <Badge className="font-mono">DOI {paper.doi}</Badge>}
          {paper.pmid && <Badge className="font-mono">PMID {paper.pmid}</Badge>}
          <Badge>Analyzed {formatDate(analysis.createdAt)}</Badge>
        </div>
      </div>
      <ExportMenu id={analysis.id} ready={analysis.status === "COMPLETED"} />
    </div>
  );
}
