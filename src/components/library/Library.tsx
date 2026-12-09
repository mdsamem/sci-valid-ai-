import Link from "next/link";
import { ChevronDown, Library as LibraryIcon, SearchX } from "lucide-react";
import { ButtonLink, Card, EmptyState, StatusPill } from "@/components/ui";
import { inputClass } from "@/components/ui/form";
import { ModeBadge } from "@/components/report/Provenance";
import { cn } from "@/lib/cn";
import { designLabel, formatDate, scoreTone, type Tone } from "@/lib/format";
import { SORTS, type LibraryQuery } from "@/lib/library";
import type { AnalysisStatus, StudyDesign } from "@/types/analysis";
import type { AnalysisSummary } from "@/types/view";

const selectClass = cn(inputClass, "pr-8");

/** Formulario GET: funciona sin JavaScript y deja los filtros en la URL. */
export function LibraryFilters({ query, specialties, designs }: { query: LibraryQuery; specialties: { slug: string; name: string }[]; designs: StudyDesign[] }) {
  const { q: _q, sort: _s, ...advanced } = query;
  const advancedCount = Object.values(advanced).filter((v) => v !== undefined).length;
  return (
    <Card className="mb-4">
      <form method="get" action="/library" className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filter library">
        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="f-q" className="mb-1 block text-xs font-medium text-ink-muted">Title</label>
          <input id="f-q" name="q" type="search" defaultValue={query.q ?? ""} placeholder="Search by title" className={inputClass} />
        </div>
        <div>
          <label htmlFor="f-sort" className="mb-1 block text-xs font-medium text-ink-muted">Sort by</label>
          <select id="f-sort" name="sort" defaultValue={query.sort} className={selectClass}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <details open={advancedCount > 0} className="group sm:col-span-2 lg:col-span-4">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-brand-700 [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            More filters{advancedCount > 0 && ` (${advancedCount} active)`}
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="f-specialty" className="mb-1 block text-xs font-medium text-ink-muted">Specialty</label>
            <select id="f-specialty" name="specialty" defaultValue={query.specialty ?? ""} className={selectClass}>
              <option value="">All specialties</option>
              {specialties.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              <option value="none">Not identified</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-design" className="mb-1 block text-xs font-medium text-ink-muted">Study type</label>
            <select id="f-design" name="design" defaultValue={query.design ?? ""} className={selectClass}>
              <option value="">All study types</option>
              {designs.map((d) => <option key={d} value={d}>{designLabel(d)}</option>)}
            </select>
          </div>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-xs font-medium text-ink-muted">Score</legend>
            <input aria-label="Minimum score" name="minScore" type="number" min={0} max={100} inputMode="numeric" placeholder="Min" defaultValue={query.minScore ?? ""} className={inputClass} />
            <input aria-label="Maximum score" name="maxScore" type="number" min={0} max={100} inputMode="numeric" placeholder="Max" defaultValue={query.maxScore ?? ""} className={inputClass} />
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1 text-xs font-medium text-ink-muted">Analysis date</legend>
            <input aria-label="From date" name="from" type="date" defaultValue={query.from ?? ""} className={inputClass} />
            <input aria-label="To date" name="to" type="date" defaultValue={query.to ?? ""} className={inputClass} />
          </fieldset>
          <div>
            <label htmlFor="f-status" className="mb-1 block text-xs font-medium text-ink-muted">Status</label>
            <select id="f-status" name="status" defaultValue={query.status ?? ""} className={selectClass}>
              <option value="">Any status</option>
              <option value="COMPLETED">Completed</option>
              <option value="PROCESSING">Processing</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
          </div>
        </details>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4 lg:justify-end">
          <ButtonLink href="/library" variant="ghost">Reset</ButtonLink>
          <button type="submit" className="h-10 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-900">Apply filters</button>
        </div>
      </form>
    </Card>
  );
}

const STATUS: Record<AnalysisStatus, { label: string; tone: Tone }> = {
  COMPLETED: { label: "Completed", tone: "ok" },
  PROCESSING: { label: "Processing", tone: "na" },
  QUEUED: { label: "Queued", tone: "na" },
  FAILED: { label: "Failed", tone: "risk" },
  CANCELLED: { label: "Cancelled", tone: "na" },
};

const scoreColor: Record<Tone, string> = { ok: "text-ok", warn: "text-warn", risk: "text-risk", na: "text-na" };

const hrefFor = (a: AnalysisSummary) =>
  a.status === "PROCESSING" || a.status === "QUEUED" ? `/analyses/${a.id}/processing` : `/analyses/${a.id}`;

export function LibraryTable({ items, filtered }: { items: AnalysisSummary[]; filtered: boolean }) {
  if (items.length === 0) {
    return (
      <Card>
        {filtered ? (
          <EmptyState icon={<SearchX className="size-5" />} title="No analyses match these filters" action={<ButtonLink href="/library" variant="secondary">Clear filters</ButtonLink>} />
        ) : (
          <EmptyState
            icon={<LibraryIcon className="size-5" />}
            title="Your library is empty"
            description="Every paper you analyze is saved here."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/analyses/new">New Analysis</ButtonLink>
                <ButtonLink href="/analyses/demo" variant="secondary">See an example report</ButtonLink>
              </div>
            }
          />
        )}
      </Card>
    );
  }
  return (
    <Card>
      <p className="border-b border-line px-5 py-3 text-sm text-ink-muted" role="status">{items.length} {items.length === 1 ? "analysis" : "analyses"}</p>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Analyzed papers</caption>
          <thead className="bg-canvas text-xs uppercase tracking-[0.06em] text-ink-muted">
            <tr>
              {["Title", "Analyzed", "Score", "Specialty", "Study type", "Status"].map((h) => (
                <th key={h} scope="col" className={cn("px-5 py-3 font-medium", h === "Score" && "text-right")}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((a) => (
              <tr key={a.id} className="hover:bg-canvas">
                <td className="max-w-xs px-5 py-3.5">
                  <Link href={hrefFor(a)} className="line-clamp-2 font-medium text-ink hover:text-brand-700 hover:underline">{a.title ?? "Untitled paper"}</Link>
                  <div className="mt-1"><ModeBadge mode={a.mode} sample={a.isSample} /></div>
                </td>
                <td className="whitespace-nowrap px-5 py-3.5 text-ink-muted">{formatDate(a.createdAt)}</td>
                <td className={cn("px-5 py-3.5 text-right font-display text-base font-semibold", scoreColor[scoreTone(a.overallScore)])}>{a.overallScore ?? "—"}</td>
                <td className="px-5 py-3.5 text-ink-muted">{a.specialty ?? "—"}</td>
                <td className="px-5 py-3.5 text-ink-muted">{designLabel(a.studyDesign)}</td>
                <td className="px-5 py-3.5"><StatusPill {...STATUS[a.status]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {items.map((a) => (
          <li key={a.id}>
            <Link href={hrefFor(a)} className="flex gap-4 px-5 py-4 hover:bg-canvas">
              <span className={cn("w-10 shrink-0 font-display text-xl font-semibold", scoreColor[scoreTone(a.overallScore)])}>{a.overallScore ?? "—"}</span>
              <div className="min-w-0 space-y-1.5">
                <p className="line-clamp-2 text-sm font-medium text-ink">{a.title ?? "Untitled paper"}</p>
                <p className="text-xs text-ink-muted">{designLabel(a.studyDesign)} · {a.specialty ?? "No specialty"} · {formatDate(a.createdAt)}</p>
                <div className="flex flex-wrap gap-1.5"><StatusPill {...STATUS[a.status]} /><ModeBadge mode={a.mode} sample={a.isSample} /></div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
