import { notFound } from "next/navigation";
import { cache } from "react";
import { getDemoAnalysis, isDemoId } from "@/demo/fixtures";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";
import { toAnalysisView } from "@/server/mappers/analysis-view";

/** Análisis visible para el usuario actual, o 404 (también si es de otro usuario). */
export const loadAnalysis = cache(async (id: string) => {
  if (isDemoId(id)) return getDemoAnalysis(id) ?? null;
  const user = await requireUser(`/analyses/${id}`);
  const found = await getDeps().repos.analyses.findWithPaper(id, user.id);
  return found ? toAnalysisView(found) : null;
});

export async function requireAnalysis(params: Promise<{ id: string }>) {
  const analysis = await loadAnalysis((await params).id);
  if (!analysis) notFound();
  return analysis;
}
