import { z } from "zod";
import { apiError, isSameOrigin, json } from "@/server/http";
import { normalizeDoi, normalizePmid } from "@/lib/validation/identifiers";
import type { LookupResponse } from "@/types/api";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";

const body = z.union([z.object({ doi: z.string().max(300) }), z.object({ pmid: z.string().max(20) })]);

/** Busca un artículo por DOI o PMID en Crossref / PubMed / Europe PMC. No descarga nada. */
export const lookupHandler = (d: AppDeps) => async (req: Request) => {
  const auth = await authenticate(req, d);
  if (!auth) return apiError(401, "Your session has expired. Please sign in again.", "unauthorized");
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  if (!d.literature) return apiError(503, "Literature search is disabled on this server.", "not_implemented");
  const limited = await d.limiters.lookup.hit(`user:${auth.session.user.id}`);
  if (!limited.ok) return apiError(429, "Too many lookups. Try again later.", "rate_limited", { "Retry-After": String(limited.retryAfterSec) });

  const parsed = body.safeParse(await req.json().catch(() => null));
  const doi = parsed.success && "doi" in parsed.data ? normalizeDoi(parsed.data.doi) : null;
  const pmid = parsed.success && "pmid" in parsed.data ? normalizePmid(parsed.data.pmid) : null;
  if (!doi && !pmid) return apiError(400, "Enter a valid DOI (10.xxxx/…) or PubMed ID (digits only).", "validation");

  const lit = d.literature;
  try {
    const [meta, epmc] = await Promise.all([
      doi ? lit.crossrefByDoi(doi) : lit.pubmedByPmid(pmid!),
      (doi ? lit.epmcByDoi(doi) : lit.epmcByPmid(pmid!)).catch(() => null),
    ]);
    const main = meta ?? epmc;
    if (!main) return apiError(404, doi ? "No record found for this DOI in Crossref." : "No record found for this PMID in PubMed.", "not_found");
    const res: LookupResponse = {
      title: main.title,
      authors: main.authors,
      journal: main.journal ?? epmc?.journal ?? null,
      year: main.year ?? epmc?.year ?? null,
      doi: main.doi ?? epmc?.doi ?? doi,
      pmid: main.pmid ?? epmc?.pmid ?? pmid,
      url: main.url,
      abstract: epmc?.abstract ?? null,
      openAccessPdfUrl: epmc?.openAccessPdfUrl ?? null,
      sources: [meta ? (doi ? "Crossref" : "PubMed") : null, epmc ? "Europe PMC" : null].filter((x): x is string => !!x),
    };
    return json(res);
  } catch {
    return apiError(502, "The scientific databases did not respond. Try again in a moment.", "internal");
  }
};
