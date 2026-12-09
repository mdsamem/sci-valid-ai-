import { ClaimsTable } from "@/components/report/DetailSections";
import { requireAnalysis } from "../data";

export default async function ClaimsPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  return <ClaimsTable claims={a.claims} />;
}
