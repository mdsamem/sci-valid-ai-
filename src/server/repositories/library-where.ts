// Traduce LibraryQuery a filtros y orden de Prisma. Función pura (sin
// importar Prisma) para poder probarla. La misma semántica que
// filterLibrary (src/lib/library.ts), que usa el repositorio en memoria.

import type { LibraryQuery } from "@/lib/library";

const dayStart = (d: string) => new Date(`${d}T00:00:00.000Z`);
const nextDay = (d: string) => new Date(dayStart(d).getTime() + 86_400_000);

export function libraryWhere(userId: string, q: LibraryQuery) {
  const score =
    q.minScore !== undefined || q.maxScore !== undefined
      ? { overallScore: { not: null, ...(q.minScore !== undefined && { gte: q.minScore }), ...(q.maxScore !== undefined && { lte: q.maxScore }) } }
      : {};
  const created =
    q.from || q.to ? { createdAt: { ...(q.from && { gte: dayStart(q.from) }), ...(q.to && { lt: nextDay(q.to) }) } } : {};
  const status =
    q.status === "PROCESSING" ? { status: { in: ["PROCESSING", "QUEUED"] as ("PROCESSING" | "QUEUED")[] } } : q.status ? { status: q.status } : {};
  const paper: Record<string, unknown> = {};
  if (q.q) paper.title = { contains: q.q, mode: "insensitive" };
  if (q.design) paper.studyType = q.design;
  if (q.specialty === "none") paper.specialtyId = null;
  else if (q.specialty) paper.specialty = { slug: q.specialty };

  return { userId, ...score, ...created, ...status, ...(Object.keys(paper).length ? { paper } : {}) };
}

export function libraryOrderBy(sort: LibraryQuery["sort"]) {
  switch (sort) {
    case "oldest":
      return [{ createdAt: "asc" as const }];
    case "score_desc":
      return [{ overallScore: { sort: "desc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }];
    case "score_asc":
      return [{ overallScore: { sort: "asc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }];
    default:
      return [{ createdAt: "desc" as const }];
  }
}
