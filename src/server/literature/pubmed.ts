import { createThrottledJson, qs, type HttpDeps } from "./http";
import type { LiteratureQuery, LiteratureRecord } from "./types";

// PubMed vía NCBI E-utilities: esearch (IDs) + esummary (metadatos), JSON.

const BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";

interface ESummaryDoc {
  uid: string;
  title?: string;
  fulljournalname?: string;
  source?: string;
  pubdate?: string;
  authors?: { name: string }[];
  articleids?: { idtype: string; value: string }[];
  pubtype?: string[];
}

export function createPubMed(deps: HttpDeps & { tool: string; email?: string; apiKey?: string }) {
  // 3 peticiones/s sin clave, 10/s con clave.
  const getJson = createThrottledJson(deps, "PubMed", deps.apiKey ? 120 : 350);
  const common = { tool: deps.tool, email: deps.email, api_key: deps.apiKey, retmode: "json" };

  async function esearch(term: string, retmax: number, sort: "relevance" | "pub_date" = "relevance"): Promise<string[]> {
    const body = await getJson<{ esearchresult?: { idlist?: string[] } }>(`${BASE}/esearch.fcgi?${qs({ ...common, db: "pubmed", term, retmax, sort })}`);
    return body.esearchresult?.idlist ?? [];
  }

  async function esummary(ids: string[]): Promise<LiteratureRecord[]> {
    if (ids.length === 0) return [];
    const body = await getJson<{ result?: Record<string, unknown> & { uids?: string[] } }>(`${BASE}/esummary.fcgi?${qs({ ...common, db: "pubmed", id: ids.join(",") })}`);
    const result = body.result ?? {};
    return (result.uids ?? []).map((uid) => {
      const d = result[uid] as ESummaryDoc;
      const doi = d.articleids?.find((a) => a.idtype === "doi")?.value?.toLowerCase();
      const year = Number(d.pubdate?.match(/\d{4}/)?.[0]);
      return {
        source: "PUBMED" as const,
        sourceId: uid,
        title: (d.title ?? "").replace(/\s+/g, " ").trim(),
        authors: (d.authors ?? []).map((a) => a.name),
        journal: d.fulljournalname ?? d.source,
        year: Number.isFinite(year) ? year : undefined,
        doi,
        pmid: uid,
        url: `https://pubmed.ncbi.nlm.nih.gov/${uid}/`,
        publicationTypes: d.pubtype,
        retrievedAt: new Date().toISOString(),
      };
    });
  }

  /** Número total de resultados (esearch con rettype=count). */
  async function count(term: string): Promise<number> {
    const body = await getJson<{ esearchresult?: { count?: string } }>(`${BASE}/esearch.fcgi?${qs({ ...common, db: "pubmed", term, rettype: "count" })}`);
    const n = Number(body.esearchresult?.count);
    if (!Number.isFinite(n)) throw new Error("PubMed count missing");
    return n;
  }

  return {
    source: "PUBMED" as const,
    count,
    async search(q: LiteratureQuery): Promise<LiteratureRecord[]> {
      const term = q.systematicReviewsOnly ? `(${q.text}) AND systematic[sb]` : q.text;
      return esummary(await esearch(term, q.limit ?? 10, q.sort));
    },
    async getByPmid(pmid: string): Promise<LiteratureRecord | null> {
      return (await esummary([pmid]))[0] ?? null;
    },
    async pmidForDoi(doi: string): Promise<string | null> {
      const ids = await esearch(`${doi}[doi]`, 2);
      return ids.length === 1 ? ids[0]! : null; // ambiguo ⇒ no se asume
    },
  };
}
