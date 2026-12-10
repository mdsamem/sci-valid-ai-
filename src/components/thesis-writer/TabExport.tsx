"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import { formatRefParts, paragraphs, parseInline, progress, wordCount, type ThesisProjectData } from "@/lib/thesis-writer";
import { deleteProject } from "./api";

const Inline = ({ text }: { text: string }) => (
  <>{parseInline(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : p.italic ? <em key={i}>{p.text}</em> : <span key={i}>{p.text}</span>))}</>
);

export function TabExport({ id, data, flush }: { id: string; data: ThesisProjectData; flush: () => Promise<boolean> }) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = progress(data);
  const c = data.config;
  const pending = data.secs.filter((s) => s.tag.toUpperCase() !== "PORTADA" && wordCount(data.text[s.id]) === 0);
  const missing = [!c.titulo && "título", !c.autor && "autor(a)", !c.inst && "institución", !c.director && "director(a)"].filter(Boolean);
  const numeric = c.citas === "Vancouver" || c.citas === "IEEE";

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Secciones", p.total], ["Listas", p.done], ["Palabras", p.words.toLocaleString("es-MX")], ["Referencias", p.refs]].map(([k, v]) => (
          <Card key={k as string} className="p-4 text-center">
            <div className="font-display text-2xl font-semibold text-ink">{v}</div>
            <div className="text-xs text-ink-muted">{k}</div>
          </Card>
        ))}
      </div>
      {(missing.length > 0 || pending.length > 0) && (
        <Alert tone="warn" title="Antes de entregar">
          {missing.length > 0 && <p>Faltan datos de la portada: {missing.join(", ")} (en “Mi tesis”).</p>}
          {pending.length > 0 && <p>Secciones sin texto: {pending.map((s) => s.label).join(", ")}.</p>}
        </Alert>
      )}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-ink">Exportar</h2>
          <Button onClick={async () => { if (await flush()) window.location.href = `/api/thesis-projects/${encodeURIComponent(id)}/export`; }}>
            <Download className="size-4" aria-hidden /> Descargar Word (.docx)
          </Button>
        </div>
        <p className="mb-4 text-sm text-ink-muted">Arial 12, interlineado 1.5, márgenes para encuadernar, portada{c.logo ? " con logo" : ""}, una sección por página y referencias en {c.citas}.</p>
        <div className="max-h-[560px] overflow-y-auto rounded-lg border border-line bg-white p-6 text-sm leading-relaxed text-ink">
          <p className="text-center font-display text-lg font-semibold">{c.titulo || "Título de la tesis"}</p>
          <p className="mb-6 text-center text-ink-muted">{[c.autor, c.inst, c.carrera, c.anio].filter(Boolean).join(" · ")}</p>
          {data.secs.filter((s) => s.tag.toUpperCase() !== "PORTADA").map((s) => {
            const t = (data.text[s.id] ?? "").trim() || (/resumen/i.test(s.label) ? c.resumen.trim() : "");
            return (
              <section key={s.id} className="mb-5">
                <h3 className="mb-2 font-semibold">{s.tag && s.tag !== "OPT" ? `${s.tag}. ` : ""}{s.label}</h3>
                {/referencia|bibliograf/i.test(s.label) && data.refs.length ? (
                  <ol className="space-y-1">{data.refs.map((r, i) => <li key={r.id}>{numeric ? `${i + 1}. ` : ""}{formatRefParts(r, c.citas).map((x, k) => (x.italic ? <em key={k}>{x.text}</em> : <span key={k}>{x.text}</span>))}</li>)}</ol>
                ) : t ? (
                  paragraphs(t).map((para, i) => <p key={i} className="mb-2 text-justify indent-6"><Inline text={para} /></p>)
                ) : (
                  <p className="italic text-ink-muted">[Pendiente de redacción]</p>
                )}
              </section>
            );
          })}
        </div>
      </Card>
      <Card className="border-risk/30 p-5">
        <h3 className="mb-2 font-medium text-ink">Eliminar esta tesis</h3>
        <p className="mb-3 text-sm text-ink-muted">Se borra de tu cuenta con todo su texto y referencias. No se puede deshacer; descarga antes el Word si lo necesitas.</p>
        {error && <p className="mb-2 text-sm text-risk">{error}</p>}
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button className="bg-risk hover:bg-risk" onClick={async () => {
              try {
                await deleteProject(id);
                router.push("/thesis");
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo eliminar.");
              }
            }}>Sí, eliminar definitivamente</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancelar</Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" aria-hidden /> Eliminar tesis</Button>
        )}
      </Card>
    </div>
  );
}
