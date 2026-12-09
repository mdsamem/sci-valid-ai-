import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { LibraryFilters, LibraryTable } from "@/components/library/Library";
import { PageHeader } from "@/components/layout/PageHeader";
import { DemoBanner } from "@/components/report/Provenance";
import { ButtonLink } from "@/components/ui";
import { hasActiveFilters, parseLibraryQuery } from "@/lib/library";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "My Library" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LibraryPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("/library");
  const query = parseLibraryQuery(await searchParams);
  const { analyses } = getDeps().repos;
  const [items, facets] = await Promise.all([analyses.listSummaries(user.id, query), analyses.facets(user.id)]);

  return (
    <>
      {items.some((a) => a.isSample) && <DemoBanner>Records labelled “Demo data” are samples, not assessments of real papers.</DemoBanner>}
      <PageHeader
        title="My Library"
        description="Every paper you have analyzed, with its score and status."
        actions={<ButtonLink href="/analyses/new"><Plus className="size-4" aria-hidden /> New Analysis</ButtonLink>}
      />
      <LibraryFilters query={query} specialties={facets.specialties} designs={facets.designs} />
      <LibraryTable items={items} filtered={hasActiveFilters(query)} />
    </>
  );
}
