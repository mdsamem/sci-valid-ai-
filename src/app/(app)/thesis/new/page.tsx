import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ThesisForm } from "@/components/thesis/ThesisForm";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "Evaluar tema de tesis" };
export const dynamic = "force-dynamic";

export default function NewThesisPage() {
  const { llmConnected, llmInfo } = getDeps();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Temas de tesis"
        title="Evaluar un tema de protocolo"
        description="Completa los datos básicos. Si ya tienes el protocolo escrito, súbelo y se evaluará completo."
      />
      <ThesisForm aiConnected={llmConnected} />
      <p className="mt-4 text-xs text-ink-muted">
        El texto del tema (y del protocolo, si lo subes) se envía a {llmInfo ? `${llmInfo.provider} (${llmInfo.model})` : "el modelo de IA configurado"} para la
        evaluación; el archivo no se guarda, solo su texto. La búsqueda de literatura se hace en PubMed y Europe PMC.
      </p>
    </div>
  );
}
