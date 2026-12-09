// Normalización de identificadores que pega el usuario (DOI, PMID o un enlace que los contenga).

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"'<>#?]+)/i;

export function normalizeDoi(raw: string): string | null {
  const m = decodeURIComponent(raw.trim()).match(DOI_RE);
  return m ? m[1]!.replace(/[.,;:)\]}]+$/, "").toLowerCase() : null;
}

export function normalizePmid(raw: string): string | null {
  const t = raw.trim().replace(/^pmid:?\s*/i, "");
  return /^\d{1,9}$/.test(t) ? t.replace(/^0+/, "") || null : null;
}

/** Saca un DOI o PMID de un enlace de doi.org, PubMed, Europe PMC o de la web de una revista. */
export function identifierFromUrl(raw: string): { doi: string } | { pmid: string } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const pubmed = url.hostname.endsWith("pubmed.ncbi.nlm.nih.gov") && url.pathname.match(/^\/(\d{1,9})\/?$/);
  if (pubmed) return { pmid: pubmed[1]! };
  const epmc = url.hostname.endsWith("europepmc.org") && url.pathname.match(/\/(?:article\/)?MED\/(\d{1,9})/i);
  if (epmc) return { pmid: epmc[1]! };
  const doi = normalizeDoi(url.pathname + url.search);
  return doi ? { doi } : null;
}
