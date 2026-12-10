import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Workspace } from "@/components/thesis-writer/Workspace";
import { ButtonLink } from "@/components/ui";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "Redacción de tesis" };
export const dynamic = "force-dynamic";

export default async function ThesisWritePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/thesis/write/${id}`);
  const project = await getDeps().repos.thesisProjects.findForUser(id, user.id);
  if (!project) notFound();
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Redacción de tesis"
        title={project.title || "Tesis sin título"}
        description="Se guarda sola en tu cuenta. La IA redacta borradores; tú revisas, corriges y citas."
        actions={
          <div className="flex flex-wrap gap-2">
            {project.evaluationId && <ButtonLink href={`/thesis/${project.evaluationId}`} variant="secondary">Ver evaluación del tema</ButtonLink>}
            <ButtonLink href="/thesis" variant="secondary"><ArrowLeft className="size-4" aria-hidden /> Mis tesis</ButtonLink>
          </div>
        }
      />
      <Workspace id={project.id} initial={project.data} initialVersion={project.version} />
    </div>
  );
}
