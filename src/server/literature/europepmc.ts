import { createThrottledJson, qs, type HttpDeps } from "./http";
import type { LiteratureQuery, LiteratureRecord } from "./types";

// Europe PMC: búsqueda con resumen (resultType=core) y enlaces a texto completo abierto.

interface EpmcResult {
  id: string;
  source: string;
  pmid?: string;
  pmcid?: string;
  doi?: string;
  title?: string;
  authorString?: string;
  journalTitle?: string;
  journalInfo?: { journal?: { title?: string } };
  pubYear?: string;
  abstractText?: string;
  pubTypeList?: { pubType?: string[] };
  fullTextUrlList?: { fullTextUrl?: { availability?: string; documentStyle?: string; url?: string }[] };
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function toEpmcRecord(r: EpmcResult): LiteratureRecord {
  const pdf = r.fullTextUrlList?.fullTextUrl?.find((u) => u.documentStyle === "pdf" && /open access|free/i.test(u.availability ?? ""));
  const url = r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`;
  return {
    source: "EUROPE_PMC",
    sourceId: `${r.source}:${r.id}`,
    title: stripTags(r.title ?? ""),
    authors: (r.authorString ?? "").replace(/\.$/, "").split(/,\s*/).filter(Boolean),
    journal: r.journalInfo?.journal?.title ?? r.journalTitle,
    year: r.pubYear ? Number(r.pubYear) : undefined,
    doi: r.doi?.toLowerCase(),
    pmid: r.pmid,
    url,
    abstract: r.abstractText ? stripTags(r.abstractText).slice(0, 2500) : undefined,
    publicationTypes: r.pubTypeList?.pubType,
    openAccessPdfUrl: pdf?.url,
    retrievedAt: new Date().toISOString(),
  };
}

export function createEuropePmc(deps: HttpDeps) {
  const getJson = createThrottledJson(deps, "Europe PMC", 200);
  const search = async (query: string, pageSize: number) => {
    const body = await getJson<{ resultList?: { result?: EpmcResult[] } }>(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${qs({ query, format: "json", resultType: "core", pageSize })}`,
    );
    return (body.resultList?.result ?? []).map(toEpmcRecord);
  };
  return {
    source: "EUROPE_PMC" as const,
    search: (q: LiteratureQuery) => search(q.text, q.limit ?? 10),
    async getByDoi(doi: string) {
      return (await search(`DOI:"${doi}"`, 1))[0] ?? null;
    },
    async getByPmid(pmid: string) {
      return (await search(`EXT_ID:${pmid} AND SRC:MED`, 1))[0] ?? null;
    },
  };
}
