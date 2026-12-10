import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ThesisProgress } from "@/components/thesis/ThesisProgress";
import { ThesisReport } from "@/components/thesis/ThesisReport";
import { NewThesisButton } from "@/components/thesis-writer/NewThesisButton";
import { ButtonLink } from "@/components/ui";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "Evaluación de tema de tesis" };
export const dynamic = "force-dynamic";

export default async function ThesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/thesis/${id}`);
  const thesis = await getDeps().repos.theses.findForUser(id, user.id);
  if (!thesis) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Evaluación de tema de tesis"
        title={thesis.title}
        description={thesis.protocolFileName ? `Protocolo evaluado: ${thesis.protocolFileName}` : "Evaluado a partir del formulario."}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            {thesis.status === "COMPLETED" && <NewThesisButton evaluationId={thesis.id} label="Redactar tesis con este tema" />}
            <ButtonLink href="/thesis" variant="secondary"><ArrowLeft className="size-4" aria-hidden /> Mis temas</ButtonLink>
          </div>
        }
      />
      {thesis.status === "COMPLETED" && thesis.result ? (
        <ThesisReport thesis={thesis} result={thesis.result} />
      ) : (
        <ThesisProgress id={thesis.id} initialStatus={thesis.status} initialError={thesis.errorMessage} />
      )}
    </div>
  );
}
