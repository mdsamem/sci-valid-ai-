import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, PenLine, Plus } from "lucide-react";
import { NewThesisButton } from "@/components/thesis-writer/NewThesisButton";
import { progress } from "@/lib/thesis-writer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, ButtonLink, Card, EmptyState, StatusPill } from "@/components/ui";
import { requireUser } from "@/server/auth/current-user";
import { getDeps } from "@/server/container";
import { VERDICT_LABEL, type ThesisStatus, type ThesisVerdict } from "@/types/thesis";

export const metadata: Metadata = { title: "Tesis" };
export const dynamic = "force-dynamic";

const STATUS: Record<ThesisStatus, string> = { QUEUED: "En cola", PROCESSING: "Evaluando", COMPLETED: "Terminada", FAILED: "Falló" };
const VERDICT_TONE: Record<ThesisVerdict, "ok" | "warn" | "risk"> = { RECOMENDADO: "ok", RECOMENDADO_CON_AJUSTES: "warn", REPLANTEAR: "warn", NO_RECOMENDADO: "risk" };

export default async function ThesisListPage() {
  const user = await requireUser("/thesis");
  const { repos } = getDeps();
  const [items, projects] = await Promise.all([repos.theses.listForUser(user.id), repos.thesisProjects.listForUser(user.id)]);
  return (
    <>
      <PageHeader
        eyebrow="Residentes"
        title="Tesis"
        description="Evalúa si un tema de protocolo es factible, novedoso y relevante; después redacta la tesis completa con apoyo de IA y descárgala en Word."
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <ButtonLink href="/thesis/new" variant="secondary"><Plus className="size-4" aria-hidden /> Evaluar tema</ButtonLink>
            <NewThesisButton label="Redactar tesis" />
          </div>
        }
      />
      <h2 className="mb-3 font-display text-lg font-semibold text-ink">Mis tesis en redacción</h2>
      {projects.length === 0 ? (
        <Card className="mb-8">
          <EmptyState
            icon={<PenLine className="size-6" />}
            title="Aún no redactas ninguna tesis"
            description="Empieza en blanco o, mejor, desde un tema evaluado: se llenan solos el planteamiento, los objetivos y las referencias de PubMed."
          />
        </Card>
      ) : (
        <Card className="mb-8 divide-y divide-line">
          {projects.map((p) => {
            const pr = progress(p.data);
            return (
              <Link key={p.id} href={`/thesis/write/${p.id}`} className="flex flex-col gap-2 p-4 hover:bg-brand-50 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{p.title || "Tesis sin título"}</p>
                  <p className="text-xs text-ink-muted">Editada {p.updatedAt.toLocaleDateString("es-MX", { dateStyle: "medium" })} · {pr.words.toLocaleString("es-MX")} palabras · {pr.refs} referencias</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={pr.pct === 100 ? "ok" : "brand"}>{pr.done}/{pr.total} secciones</Badge>
                </div>
              </Link>
            );
          })}
        </Card>
      )}
      <h2 className="mb-3 font-display text-lg font-semibold text-ink">Temas evaluados</h2>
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
