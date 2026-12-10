// Búsqueda REAL de literatura para valorar la novedad de un tema de tesis.
// Los recuentos y las referencias salen de PubMed / Europe PMC; la IA solo
// propone los conceptos de búsqueda y después comenta lo encontrado.
import { citationOf, type Literature } from "@/server/literature/service";
import type { LiteratureRecord } from "@/server/literature/types";
import type { ThesisLiterature, ThesisReference } from "@/types/thesis";

const clean = (c: string) => c.replace(/[()[\]"]/g, " ").replace(/\s+/g, " ").trim();

export function buildQuery(concepts: string[]): string {
  return concepts
    .map(clean)
    .filter((c) => c.length >= 2)
    .slice(0, 5)
    .map((c) => `(${c})`)
    .join(" AND ");
}

const isReview = (r: LiteratureRecord) =>
  (r.publicationTypes ?? []).some((t) => /systematic review|meta-analysis/i.test(t)) || /systematic review|meta-analys/i.test(r.title);

export async function searchThesisLiterature(lit: Literature, concepts: string[], now = new Date()): Promise<ThesisLiterature> {
  const errors: string[] = [];
  const safe = async <T>(label: string, p: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await p;
    } catch {
      errors.push(label);
      return fallback;
    }
  };

  // Si la combinación completa no da resultados, se relaja a los 2 primeros conceptos.
  let usable = concepts.map(clean).filter((c) => c.length >= 2).slice(0, 5);
  let query = buildQuery(usable);
  if (!query) return { query: "", total: null, lastFiveYears: null, systematicReviews: null, references: [], errors: ["Sin conceptos de búsqueda"] };
  let total = await safe("PubMed", lit.pubmedCount(query), null as number | null);
  if (total === 0 && usable.length > 2) {
    usable = usable.slice(0, 2);
    query = buildQuery(usable);
    total = await safe("PubMed", lit.pubmedCount(query), null as number | null);
  }

  const since = now.getFullYear() - 4;
  const [lastFiveYears, systematicReviews, reviews, recent] = await Promise.all([
    safe("PubMed", lit.pubmedCount(`${query} AND (${since}:3000[dp])`), null as number | null),
    safe("PubMed", lit.pubmedCount(`${query} AND systematic[sb]`), null as number | null),
    safe("PubMed", lit.pubmedSearch(query, 3, true), [] as LiteratureRecord[]),
    safe("PubMed", lit.pubmedSearch(query, 7), [] as LiteratureRecord[]),
  ]);

  let records = [...reviews, ...recent];
  if (records.length === 0) records = await safe("Europe PMC", lit.epmcSearch(usable.join(" AND "), 8), [] as LiteratureRecord[]);

  const seen = new Set<string>();
  const references: ThesisReference[] = [];
  for (const r of records) {
    const key = r.pmid ?? r.doi ?? r.title.toLowerCase();
    if (!r.title || seen.has(key)) continue;
    seen.add(key);
    references.push({
      ref: `R${references.length + 1}`,
      citation: citationOf(r),
      source: r.source === "EUROPE_PMC" ? "EUROPE_PMC" : "PUBMED",
      pmid: r.pmid,
      doi: r.doi,
      url: r.url,
      year: r.year,
      isReview: isReview(r),
    });
    if (references.length >= 10) break;
  }
  return { query, total, lastFiveYears, systematicReviews, references, errors: [...new Set(errors)].sort() };
}
