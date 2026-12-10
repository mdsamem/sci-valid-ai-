// EvidenceComparisonService + enriquecimiento de metadatos.
// Todo lo que se muestra al usuario procede de un registro recuperado de
// una fuente verificable, con su identificador y enlace.

import { createHash } from "node:crypto";
import type { ExtractedPaper } from "@/server/ai/services/contracts";
import type { LiteratureCacheRepository } from "@/server/repositories/types";
import type { ReferenceView } from "@/types/view";
import { createClinicalTrials, findNctIds } from "./clinicaltrials";
import { createCrossref } from "./crossref";
import { createEuropePmc } from "./europepmc";
import type { HttpDeps } from "./http";
import { createPubMed } from "./pubmed";
import type { LiteratureRecord, LiteratureSource } from "./types";

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface LiteratureConfig extends Omit<HttpDeps, "userAgent"> {
  contactEmail?: string;
  ncbiApiKey?: string;
  ncbiTool: string;
  cache: LiteratureCacheRepository;
}

export function createLiterature(cfg: LiteratureConfig) {
  const http: HttpDeps = { ...cfg, userAgent: `SCI-VALID-AI/0.8 (${cfg.contactEmail ? `mailto:${cfg.contactEmail}` : "no contact configured"})` };
  const crossref = createCrossref({ ...http, mailto: cfg.contactEmail });
  const pubmed = createPubMed({ ...http, tool: cfg.ncbiTool, email: cfg.contactEmail, apiKey: cfg.ncbiApiKey });
  const epmc = createEuropePmc(http);
  const ctgov = createClinicalTrials(http);

  /** Memoriza en BD por (fuente, consulta) durante 7 días. */
  async function cached<T>(source: LiteratureSource, key: string, load: () => Promise<T>): Promise<T> {
    const k = createHash("sha256").update(key).digest("hex");
    const now = new Date();
    const hit = await cfg.cache.get(source, k, now);
    if (hit !== null) return hit as T;
    const value = await load();
    await cfg.cache.set(source, k, value as unknown, new Date(now.getTime() + TTL_MS));
    return value;
  }

  return {
    crossrefByDoi: (doi: string) => cached("CROSSREF", `doi:${doi}`, () => crossref.getByDoi(doi)),
    pubmedByPmid: (pmid: string) => cached("PUBMED", `pmid:${pmid}`, () => pubmed.getByPmid(pmid)),
    pubmedPmidForDoi: (doi: string) => cached("PUBMED", `doi2pmid:${doi}`, () => pubmed.pmidForDoi(doi)),
    pubmedSearch: (text: string, limit: number, systematicReviewsOnly = false) =>
      cached("PUBMED", `search:${systematicReviewsOnly}:${limit}:${text}`, () => pubmed.search({ text, limit, systematicReviewsOnly })),
    pubmedCount: (term: string) => cached("PUBMED", `count:${term}`, () => pubmed.count(term)),
    epmcSearch: (text: string, limit: number) => cached("EUROPE_PMC", `search:${limit}:${text}`, () => epmc.search({ text, limit })),
    epmcByDoi: (doi: string) => cached("EUROPE_PMC", `doi:${doi}`, () => epmc.getByDoi(doi)),
    epmcByPmid: (pmid: string) => cached("EUROPE_PMC", `pmid:${pmid}`, () => epmc.getByPmid(pmid)),
    trialByNct: (nct: string) => cached("CLINICALTRIALS_GOV", `nct:${nct}`, () => ctgov.getByNct(nct)),
  };
}
export type Literature = ReturnType<typeof createLiterature>;

// ── Términos de búsqueda ───────────────────────────────────────

const STOP = new Set(
  "a an and are as at be by compared comparison for from in into is of on or the their this to versus vs with without study studies analysis patients patient based using use new role among after before during between case report review systematic meta-analysis retrospective prospective cohort trial randomised randomized controlled clinical evaluation assessment development validation diagnostic accuracy".split(" "),
);

/** Términos clave del título (sin palabras vacías ni de diseño), en orden de aparición. */
export function searchTerms(title: string, max = 6): string[] {
  const words = title
    .replace(/[“”"()[\]:;,.?!]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w));
  return [...new Map(words.map((w) => [w.toLowerCase(), w])).values()].slice(0, max);
}

// ── Enriquecimiento de metadatos ───────────────────────────────

export interface MetadataEnrichment {
  title?: string;
  authors?: string[];
  journal?: string;
  year?: number;
  doi?: string;
  pmid?: string;
  sources: string[];
}

export async function enrichMetadata(lit: Literature, ids: { doi: string | null; pmid: string | null }): Promise<MetadataEnrichment | null> {
  if (ids.doi) {
    const cr = await lit.crossrefByDoi(ids.doi);
    if (!cr) return null;
    const pmid = ids.pmid ?? (await lit.pubmedPmidForDoi(ids.doi).catch(() => null)) ?? undefined;
    return { title: cr.title || undefined, authors: cr.authors.length ? cr.authors : undefined, journal: cr.journal, year: cr.year, doi: cr.doi, pmid, sources: pmid && !ids.pmid ? ["Crossref", "PubMed"] : ["Crossref"] };
  }
  if (ids.pmid) {
    const pm = await lit.pubmedByPmid(ids.pmid);
    if (!pm) return null;
    return { title: pm.title || undefined, authors: pm.authors.length ? pm.authors : undefined, journal: pm.journal, year: pm.year, doi: pm.doi, pmid: pm.pmid, sources: ["PubMed"] };
  }
  return null;
}

// ── Evidencia relacionada ──────────────────────────────────────

const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export interface RelatedEvidence {
  query: string;
  records: LiteratureRecord[];
  /** Registros de ensayo citados en el propio artículo (NCT…). */
  registrations: LiteratureRecord[];
  /** Fuentes que fallaron: se informa, no se oculta. */
  errors: string[];
}

export async function findRelatedEvidence(
  lit: Literature,
  paper: Pick<ExtractedPaper, "title" | "doi" | "pmid" | "fullText">,
  limit = 8,
): Promise<RelatedEvidence> {
  const errors: string[] = [];
  const terms = searchTerms(paper.title.value ?? "");
  const query = terms.join(" ");
  const safe = async <T>(label: string, p: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await p;
    } catch {
      errors.push(label);
      return fallback;
    }
  };

  const nctIds = findNctIds(paper.fullText).slice(0, 3);
  const [reviews, general, registrations] = await Promise.all([
    terms.length >= 2 ? safe("PubMed", lit.pubmedSearch(terms.join(" AND "), 4, true), []) : Promise.resolve([]),
    terms.length >= 2 ? safe("Europe PMC", lit.epmcSearch(terms.slice(0, 5).join(" AND "), 10), []) : Promise.resolve([]),
    Promise.all(nctIds.map((id) => safe("ClinicalTrials.gov", lit.trialByNct(id), null))).then((xs) => xs.filter((x): x is LiteratureRecord => !!x)),
  ]);

  // Revisiones primero (mayor nivel de evidencia), sin duplicados y sin el propio artículo.
  const self = { doi: paper.doi.value?.toLowerCase(), pmid: paper.pmid.value, title: normTitle(paper.title.value ?? "") };
  const index = new Map<string, number>();
  const records: LiteratureRecord[] = [];
  for (const r of [...reviews, ...general]) {
    const keys = [r.doi && `doi:${r.doi}`, r.pmid && `pmid:${r.pmid}`, `t:${normTitle(r.title)}`].filter(Boolean) as string[];
    const isSelf = (self.doi && r.doi === self.doi) || (self.pmid && r.pmid === self.pmid) || (self.title && normTitle(r.title) === self.title);
    if (isSelf || !r.title) continue;
    const dup = keys.map((k) => index.get(k)).find((i) => i !== undefined);
    if (dup !== undefined) {
      // Mismo artículo en PubMed y Europe PMC: se conserva el registro que trae resumen,
      // con los tipos de publicación de PubMed.
      const prev = records[dup]!;
      if (!prev.abstract && r.abstract) records[dup] = { ...r, publicationTypes: prev.publicationTypes ?? r.publicationTypes };
      continue;
    }
    keys.forEach((k) => index.set(k, records.length));
    records.push(r);
  }
  return { query, records: records.slice(0, limit), registrations, errors: [...new Set(errors)].sort() };
}

export function citationOf(r: LiteratureRecord): string {
  const authors = r.authors.length > 3 ? `${r.authors.slice(0, 3).join(", ")}, et al.` : r.authors.join(", ");
  return [authors, r.title.replace(/\.$/, ""), r.journal, r.year].filter(Boolean).join(". ") + ".";
}

export function toReference(r: LiteratureRecord, relation: ReferenceView["relation"], note?: string): Omit<ReferenceView, "id"> & { id: string } {
  return {
    id: `${r.source}:${r.sourceId}`,
    citation: citationOf(r),
    source: r.source,
    doi: r.doi,
    pmid: r.pmid,
    url: r.url,
    relation,
    note,
  };
}
