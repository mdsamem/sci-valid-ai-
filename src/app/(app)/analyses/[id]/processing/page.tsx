import type { Metadata } from "next";
import { ProcessingView } from "@/components/analysis/ProcessingView";
import { PageHeader } from "@/components/layout/PageHeader";
import { DemoBanner } from "@/components/report/Provenance";
import { isDemoId } from "@/demo/fixtures";

export const metadata: Metadata = { title: "Analyzing" };

export default async function ProcessingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const demo = isDemoId(id);
  return (
    <div className="mx-auto max-w-2xl">
      {demo && (
        <DemoBanner>This is a demo run: the steps advance on a timer and no paper is being analyzed.</DemoBanner>
      )}
      <PageHeader eyebrow="Processing" title="Analyzing your paper..." description={demo ? undefined : "You can leave this page; the analysis keeps running and will appear in your library."} />
      <ProcessingView id={id} demo={demo} reportHref={demo ? "/analyses/demo" : `/analyses/${id}`} />
    </div>
  );
}
