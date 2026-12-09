"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink, FileDown, Search } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { Alert, Field, describedBy, inputClass } from "@/components/ui/form";
import { ApiError, lookupPaper } from "@/lib/api/client";
import { identifierFromUrl, normalizeDoi, normalizePmid } from "@/lib/validation/identifiers";
import type { LookupResponse } from "@/types/api";

type Kind = "doi" | "pmid" | "url";

const COPY: Record<Kind, { label: string; placeholder: string; hint: string }> = {
  doi: { label: "DOI", placeholder: "10.xxxx/xxxxx or https://doi.org/…", hint: "Looked up in Crossref and Europe PMC." },
  pmid: { label: "PubMed ID", placeholder: "e.g. 12345678", hint: "Looked up in PubMed and Europe PMC." },
  url: { label: "Article URL", placeholder: "https://doi.org/… · pubmed.ncbi.nlm.nih.gov/… · journal page with a DOI", hint: "We read the DOI or PMID from the link; the page itself is not downloaded." },
};

export function IdentifierLookup({ kind, onUploadInstead }: { kind: Kind; onUploadInstead: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LookupResponse | null>(null);
  const id = `lookup-${kind}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);
    const parsed =
      kind === "doi" ? (normalizeDoi(value) ? { doi: normalizeDoi(value)! } : null)
      : kind === "pmid" ? (normalizePmid(value) ? { pmid: normalizePmid(value)! } : null)
      : identifierFromUrl(value);
    if (!parsed) {
      setError(kind === "url" ? "No DOI or PubMed ID found in this link." : `Enter a valid ${COPY[kind].label}.`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setResult(await lookupPaper(parsed));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Lookup failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <Field id={id} label={COPY[kind].label} hint={COPY[kind].hint} error={error ?? undefined}>
          <div className="flex gap-2">
            <input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder={COPY[kind].placeholder} className={`${inputClass} font-mono`} {...describedBy(id, error ?? undefined, COPY[kind].hint)} />
            <Button type="submit" disabled={busy || !value.trim()} className="h-11 shrink-0">
              <Search className="size-4" aria-hidden /> {busy ? "Looking up…" : "Look up"}
            </Button>
          </div>
        </Field>
      </form>

      {result && (
        <div className="space-y-3 rounded-xl border border-line p-4" aria-live="polite">
          <div className="flex flex-wrap gap-1.5">
            {result.sources.map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}
          </div>
          <p className="font-display font-semibold text-ink">{result.title}</p>
          <p className="text-sm text-ink-muted">
            {[result.authors.slice(0, 4).join(", ") + (result.authors.length > 4 ? ", et al." : ""), result.journal, result.year].filter(Boolean).join(" · ")}
          </p>
          <p className="font-mono text-xs text-ink-muted">{[result.doi && `DOI ${result.doi}`, result.pmid && `PMID ${result.pmid}`].filter(Boolean).join(" · ")}</p>
          {result.abstract && (
            <details>
              <summary className="cursor-pointer text-sm text-brand-700">Abstract</summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{result.abstract}</p>
            </details>
          )}
          {result.openAccessPdfUrl ? (
            <Alert tone="ok" title="Open-access PDF available">
              <a href={result.openAccessPdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline">
                <FileDown className="size-4" aria-hidden /> Download the PDF
              </a>
              , then upload it to run the full appraisal.
            </Alert>
          ) : (
            <Alert tone="info" title="Full text needed">
              No open-access PDF was found. Get the PDF from your library or the publisher and upload it: the appraisal needs the methods and results, not just the abstract.
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onUploadInstead}>Upload the PDF</Button>
            <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1 rounded-lg px-4 text-sm font-medium text-brand-700 hover:bg-brand-50">
              Open article <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
