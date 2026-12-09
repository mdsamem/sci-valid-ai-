import { notFound } from "next/navigation";
import { SpecialtyReviewPanel } from "@/components/report/DetailSections";
import { requireAnalysis } from "../data";

export default async function PathologyPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  // Solo existe si el artículo fue identificado como de Anatomía Patológica.
  if (a.specialtyReview?.specialtySlug !== "pathology") notFound();
  return <SpecialtyReviewPanel review={a.specialtyReview} />;
}
