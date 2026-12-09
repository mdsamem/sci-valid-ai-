import { createThrottledJson, LiteratureError, qs, type HttpDeps } from "./http";
import type { LiteratureRecord } from "./types";

// Crossref: metadatos autoritativos por DOI (revista, año, autores, título).

interface CrossrefWork {
  DOI: string;
  URL?: string;
  title?: string[];
  "container-title"?: string[];
  author?: { given?: string; family?: string; name?: string }[];
  issued?: { "date-parts"?: (number | null)[][] };
  published?: { "date-parts"?: (number | null)[][] };
  type?: string;
}

export function createCrossref(deps: HttpDeps & { mailto?: string }) {
  // Polite pool: DOI lookup 10/s → 120 ms entre llamadas.
  const getJson = createThrottledJson(deps, "Crossref", 120);
  return {
    source: "CROSSREF" as const,
    async getByDoi(doi: string): Promise<LiteratureRecord | null> {
      const path = encodeURIComponent(doi).replace(/%2F/gi, "/");
      try {
        const query = qs({ mailto: deps.mailto });
        const body = await getJson<{ status: string; message: CrossrefWork }>(`https://api.crossref.org/works/${path}${query ? `?${query}` : ""}`);
        const w = body.message;
        const year = w.issued?.["date-parts"]?.[0]?.[0] ?? w.published?.["date-parts"]?.[0]?.[0] ?? undefined;
        return {
          source: "CROSSREF",
          sourceId: w.DOI.toLowerCase(),
          title: (w.title?.[0] ?? "").replace(/\s+/g, " ").trim(),
          authors: (w.author ?? []).map((a) => a.name ?? [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean),
          journal: w["container-title"]?.[0],
          year: year ?? undefined,
          doi: w.DOI.toLowerCase(),
          url: w.URL ?? `https://doi.org/${w.DOI}`,
          retrievedAt: new Date().toISOString(),
        };
      } catch (e) {
        if (e instanceof LiteratureError && e.message.endsWith("not found")) return null;
        throw e;
      }
    },
  };
}
