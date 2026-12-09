import type { Metadata } from "next";
import { AlertOctagon, Award, FileText, Gauge, Plus } from "lucide-react";
import { RecentAnalysesList, StatTile } from "@/components/dashboard/Dashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { DemoBanner } from "@/components/report/Provenance";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import { parseLibraryQuery } from "@/lib/library";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const { analyses } = getDeps().repos;
  const [stats, recent] = await Promise.all([analyses.stats(user.id), analyses.listSummaries(user.id, parseLibraryQuery({}), 5)]);

  return (
    <>
      {recent.some((a) => a.isSample) && <DemoBanner>Records labelled “Demo data” are samples, not assessments of real papers.</DemoBanner>}
      <PageHeader
        title="Dashboard"
        description={`Welcome${user.name ? `, ${user.name}` : ""}. Your critical appraisal activity at a glance.`}
        actions={
          <ButtonLink href="/analyses/new" size="lg">
            <Plus className="size-4" aria-hidden /> New Analysis
          </ButtonLink>
        }
      />
      {stats.total === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="size-5" />}
            title="Analyze your first paper"
            description="Upload a PDF. Your analyses, scores and alerts will appear here."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/analyses/new">Upload a PDF</ButtonLink>
                <ButtonLink href="/analyses/demo" variant="secondary">See an example report</ButtonLink>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Papers analyzed" value={stats.total} hint={`${stats.completed} completed`} icon={<FileText className="size-4" />} />
            <StatTile label="Average score" value={stats.averageScore ?? "—"} hint={stats.averageScore == null ? "No scored analyses yet" : "Scored analyses"} icon={<Gauge className="size-4" />} />
            <StatTile label="High-evidence papers" value={stats.highEvidence} hint="Score ≥ 80" icon={<Award className="size-4" />} accent="ok" />
            <StatTile label="Critical alerts" value={stats.withCriticalAlerts} hint="Papers with critical concerns" icon={<AlertOctagon className="size-4" />} accent="risk" />
          </div>
          <div className="mt-6">
            <RecentAnalysesList items={recent} />
          </div>
        </>
      )}
    </>
  );
}
