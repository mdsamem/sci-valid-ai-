import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, ButtonLink, Card, EmptyState, StatusPill } from "@/components/ui";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";
import { VERDICT_LABEL, type ThesisStatus, type ThesisVerdict } from "@/types/thesis";

export const metadata: Metadata = { title: "Temas de tesis" };
export const dynamic = "force-dynamic";

const STATUS: Record<ThesisStatus, string> = { QUEUED: "En cola", PROCESSING: "Evaluando", COMPLETED: "Terminada", FAILED: "Falló" };
const VERDICT_TONE: Record<ThesisVerdict, "ok" | "warn" | "risk"> = { RECOMENDADO: "ok", RECOMENDADO_CON_AJUSTES: "warn", REPLANTEAR: "warn", NO_RECOMENDADO: "risk" };

export default async function ThesisListPage() {
  const user = await requireUser("/thesis");
  const items = await getDeps().repos.theses.listForUser(user.id);
  return (
    <>
      <PageHeader
        eyebrow="Residentes"
        title="Temas de tesis"
        description="Evalúa si un tema de protocolo es factible, novedoso y relevante, con pros, contras y sugerencias."
        actions={<ButtonLink href="/thesis/new"><Plus className="size-4" aria-hidden /> Nueva evaluación</ButtonLink>}
      />
      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<GraduationCap className="size-6" />}
            title="Aún no hay evaluaciones"
            description="Escribe tu tema o sube tu protocolo y obtén una evaluación con criterios FINER y búsqueda real en PubMed."
            action={<ButtonLink href="/thesis/new">Evaluar un tema</ButtonLink>}
          />
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {items.map((t) => (
            <Link key={t.id} href={`/thesis/${t.id}`} className="flex flex-col gap-2 p-4 hover:bg-brand-50 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{t.title}</p>
                <p className="text-xs text-ink-muted">{t.createdAt.toLocaleDateString("es-MX", { dateStyle: "medium" })}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.status === "COMPLETED" && t.verdict ? (
                  <>
                    <StatusPill tone={VERDICT_TONE[t.verdict]} label={VERDICT_LABEL[t.verdict]} />
                    {t.overallScore != null && <Badge tone="neutral">{t.overallScore}/100</Badge>}
                  </>
                ) : (
                  <Badge tone={t.status === "FAILED" ? "risk" : "brand"}>{STATUS[t.status]}</Badge>
                )}
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
