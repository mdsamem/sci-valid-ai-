import { RelatedEvidenceList, RelevancePanel } from "@/components/report/DetailSections";
import { requireAnalysis } from "../data";

export default async function RelevancePage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  return (
    <div className="space-y-6">
      <RelevancePanel relevance={a.relevance} />
      {(a.references.length > 0 || !a.isSample) && <RelatedEvidenceList references={a.references} />}
    </div>
  );
}
