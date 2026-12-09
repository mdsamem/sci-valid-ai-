import { StatAuditList } from "@/components/report/DetailSections";
import { requireAnalysis } from "../data";

export default async function StatisticsPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  return <StatAuditList items={a.statistics} />;
}
