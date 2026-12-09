import type { Metadata } from "next";
import { GitCompareArrows } from "lucide-react";
import { ComparisonBars, ComparisonLegend, ComparisonVerdictCard } from "@/components/compare/Compare";
import { ComparePicker } from "@/components/compare/ComparePicker";
import { PageHeader } from "@/components/layout/PageHeader";
import { DemoBanner } from "@/components/report/Provenance";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import { DEMO_SUMMARIES } from "@/demo/fixtures";
import { MIN_COMPARE, compareAnalyses, parseCompareIds } from "@/lib/compare";
import { parseLibraryQuery } from "@/lib/library";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "Compare Papers" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("/compare");
  const sp = await searchParams;
  // ?sample=1 muestra la comparación con los ejemplos (sin mezclar con datos del usuario).
  const sample = sp.sample === "1";
  const options = sample
    ? DEMO_SUMMARIES.filter((a) => a.status === "COMPLETED")
    : await getDeps().repos.analyses.listSummaries(user.id, parseLibraryQuery({ status: "COMPLETED" }));
  const ids = parseCompareIds(sp.ids).filter((id) => options.some((o) => o.id === id));
  const items = ids.map((id) => options.find((o) => o.id === id)!);
  const ready = items.length >= MIN_COMPARE;

  return (
    <>
      {options.some((a) => a.isSample) && <DemoBanner>Records labelled “Demo data” are samples, not assessments of real papers.</DemoBanner>}
      <PageHeader title="Compare Papers" description="Compare previously analyzed papers on the same scale." />
      {options.length < MIN_COMPARE ? (
        <Card>
          <EmptyState
            icon={<GitCompareArrows className="size-5" />}
            title="You need at least two completed analyses"
            description="Analyze more papers, or try the comparison with sample data."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/analyses/new">New Analysis</ButtonLink>
                <ButtonLink href="/compare?sample=1&ids=demo&ids=demo-3" variant="secondary">Try with sample data</ButtonLink>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <ComparePicker options={options} selected={ids} sample={sample} />
          {ready && (
            <>
              <ComparisonLegend items={items} />
              <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
                <ComparisonBars items={items} />
                <ComparisonVerdictCard items={items} verdict={compareAnalyses(items)} />
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
