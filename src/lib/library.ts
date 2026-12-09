// Filtros de la biblioteca. El estado vive en la URL (?q=&minScore=…), así
// los filtros se comparten por enlace y el botón "atrás" funciona.
// Fase 5 traduce este mismo objeto a un `where` de Prisma.

import { z } from "zod";
import type { AnalysisSummary } from "@/types/view";

const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(min).max(max).optional()).catch(undefined);
const optionalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
const optionalText = z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : undefined), z.string().max(200).optional()).catch(undefined);

export const SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  score_desc: "Highest score",
  score_asc: "Lowest score",
} as const;

export const libraryQuerySchema = z.object({
  q: optionalText,
  minScore: optionalInt(0, 100),
  maxScore: optionalInt(0, 100),
  from: optionalDate,
  to: optionalDate,
  specialty: optionalText,
  design: optionalText,
  status: z.enum(["COMPLETED", "PROCESSING", "FAILED"]).optional().catch(undefined),
  sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS, ...(keyof typeof SORTS)[]]).catch("newest"),
});
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

type RawParams = Record<string, string | string[] | undefined>;

export function parseLibraryQuery(params: RawParams): LibraryQuery {
  const flat = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return libraryQuerySchema.parse(flat);
}

export function hasActiveFilters(q: LibraryQuery): boolean {
  return Object.entries(q).some(([k, v]) => k !== "sort" && v !== undefined);
}

export function filterLibrary(items: AnalysisSummary[], q: LibraryQuery): AnalysisSummary[] {
  const text = q.q?.toLowerCase();
  const out = items.filter((a) => {
    if (text && !(a.title ?? "").toLowerCase().includes(text)) return false;
    if (q.minScore !== undefined && (a.overallScore == null || a.overallScore < q.minScore)) return false;
    if (q.maxScore !== undefined && (a.overallScore == null || a.overallScore > q.maxScore)) return false;
    const day = a.createdAt.slice(0, 10);
    if (q.from && day < q.from) return false;
    if (q.to && day > q.to) return false;
    if (q.specialty && (q.specialty === "none" ? a.specialtySlug !== null : a.specialtySlug !== q.specialty)) return false;
    if (q.design && a.studyDesign !== q.design) return false;
    if (q.status === "PROCESSING" && !(a.status === "PROCESSING" || a.status === "QUEUED")) return false;
    if (q.status && q.status !== "PROCESSING" && a.status !== q.status) return false;
    return true;
  });
  // Sin puntuación siempre al final, en ambos sentidos (igual que la BD: NULLS LAST).
  const score = (a: AnalysisSummary, dir: 1 | -1) => a.overallScore ?? (dir === 1 ? Infinity : -Infinity);
  const sorters: Record<LibraryQuery["sort"], (a: AnalysisSummary, b: AnalysisSummary) => number> = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
    score_desc: (a, b) => score(b, -1) - score(a, -1) || b.createdAt.localeCompare(a.createdAt),
    score_asc: (a, b) => score(a, 1) - score(b, 1) || b.createdAt.localeCompare(a.createdAt),
  };
  return out.sort(sorters[q.sort]);
}
