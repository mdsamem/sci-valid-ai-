import { FileSearch, Microscope, Shapes } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, Card, CardBody, CardHeader, StatusPill } from "@/components/ui";
import { designLabel, type Tone } from "@/lib/format";
import type { ConfidenceLevel } from "@/types/analysis";
import type { DesignClassification, ExtractionSummary, FieldSource } from "@/types/extraction";
import type { PaperView } from "@/types/view";
import { ProvenanceTag } from "./Provenance";

const CONFIDENCE: Record<ConfidenceLevel, { label: string; tone: Tone }> = {
  HIGH: { label: "High confidence", tone: "ok" },
  MODERATE: { label: "Moderate confidence", tone: "warn" },
  LOW: { label: "Low confidence", tone: "risk" },
  VERY_LOW: { label: "Very low confidence", tone: "risk" },
};

const LOCATION = { title: "Title", abstract: "Abstract", body: "Full text" } as const;

/** Resalta la frase encontrada dentro de la cita. */
function Highlight({ quote, term }: { quote: string; term: string }) {
  const i = quote.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{quote}</>;
  return (
    <>
      {quote.slice(0, i)}
      <mark className="rounded bg-brand-100 px-0.5 text-ink">{quote.slice(i, i + term.length)}</mark>
      {quote.slice(i + term.length)}
    </>
  );
}

export function StudyDesignCard({ c }: { c: DesignClassification }) {
  const unknown = c.design === "UNKNOWN";
  return (
    <Card>
      <CardHeader icon={<Shapes className="size-5" />} title="Study design" description="Identified from indicator phrases in the paper. References are excluded." />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-display text-lg font-semibold text-ink">{unknown ? "Not identified" : designLabel(c.design)}</p>
          {!unknown && <StatusPill {...CONFIDENCE[c.confidence]} />}
          <ProvenanceTag provenance={c.provenance} />
        </div>
        {unknown && <p className="text-sm text-ink-muted">The paper does not contain enough design-specific wording to classify it reliably. This will be revisited by the AI model.</p>}
        {c.alternative && <p className="text-sm text-ink-muted">Could also be: <span className="font-medium text-ink">{designLabel(c.alternative)}</span></p>}
        {c.reportingGuidelines.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
            Reporting guideline{c.reportingGuidelines.length > 1 ? "s" : ""}:
            {c.reportingGuidelines.map((g) => <Badge key={g} tone="brand" className="font-mono">{g}</Badge>)}
          </div>
        )}
        {c.evidence.length > 0 && (
          <details className="group" open={!unknown}>
            <summary className="cursor-pointer text-sm font-medium text-brand-700">Why this design ({c.evidence.length})</summary>
            <ul className="mt-3 space-y-2.5">
              {c.evidence.map((e, i) => (
                <li key={i} className="border-l-2 border-brand-200 pl-3 text-sm">
                  <p className="text-ink-muted"><Highlight quote={e.quote} term={e.term} /></p>
                  <p className="mt-0.5 text-xs text-ink-muted">{LOCATION[e.location]}{e.page ? ` · p. ${e.page}` : ""}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
        {c.specialtySlug === "pathology" && (
          <div className="rounded-xl bg-brand-50 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-brand-700"><Microscope className="size-4" aria-hidden /> Anatomía Patológica detected</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {c.specialtyTerms.map((t) => <Badge key={t}>{t}</Badge>)}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function Row({ label, source, children }: { label: string; source?: FieldSource; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-start sm:gap-3">
      <dt className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 text-sm text-ink">{children}</dd>
      <dd className="flex gap-1.5 sm:justify-end">
        {source ? (
          <>
            <ProvenanceTag provenance={source.provenance} />
            {source.page && <Badge>p. {source.page}</Badge>}
          </>
        ) : null}
      </dd>
    </div>
  );
}

const NotFound = ({ hint }: { hint?: string }) => <span className="text-ink-muted">Not found{hint ? ` — ${hint}` : ""}</span>;

export function ExtractionCard({ x, paper }: { x: ExtractionSummary; paper: PaperView }) {
  const titleFromFile = !x.fields.title && paper.title?.startsWith("File: ");
  return (
    <Card>
      <CardHeader
        icon={<FileSearch className="size-5" />}
        title="Extracted from the PDF"
        description={`${x.pageCount} page(s) · ~${x.wordCount.toLocaleString("en")} words analysed${x.referencesFound ? " · reference list excluded" : ""}${x.verifiedBy?.length ? ` · metadata verified with ${x.verifiedBy.join(" and ")}` : ""}`}
      />
      <CardBody className="pt-1">
        <dl className="divide-y divide-line">
          <Row label="Title" source={x.fields.title}>{x.fields.title ? paper.title : <NotFound hint={titleFromFile ? "showing the file name" : undefined} />}</Row>
          <Row label="Authors" source={x.fields.authors}>{x.fields.authors ? paper.authors.join(", ") : <NotFound />}</Row>
          <Row label="Year" source={x.fields.year}>{x.fields.year ? paper.year : <NotFound />}</Row>
          <Row label="DOI" source={x.fields.doi}>{x.fields.doi ? <span className="font-mono text-xs break-all">{paper.doi}</span> : <NotFound />}</Row>
          <Row label="PMID" source={x.fields.pmid}>{x.fields.pmid ? <span className="font-mono text-xs">{paper.pmid}</span> : <NotFound />}</Row>
          <Row label="Journal" source={x.fields.journal}>
            {x.fields.journal && paper.journal ? paper.journal : <span className="text-ink-muted">Not found — retrieved from Crossref when the paper has a DOI.</span>}
          </Row>
          <Row label="Abstract" source={x.fields.abstract}>
            {paper.abstract ? (
              <details>
                <summary className="cursor-pointer text-brand-700">Show abstract</summary>
                <p className="mt-2 leading-relaxed text-ink-muted">{paper.abstract}</p>
              </details>
            ) : (
              <NotFound />
            )}
          </Row>
          <Row label="Sections">
            {x.sections.length ? (
              <span className="flex flex-wrap gap-1.5">
                {x.sections.map((s, i) => <Badge key={i} title={`Page ${s.page}`}>{s.heading}</Badge>)}
              </span>
            ) : (
              <NotFound hint="the full text is analysed as one block" />
            )}
          </Row>
        </dl>
      </CardBody>
    </Card>
  );
}
