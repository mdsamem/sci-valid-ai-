"use client";

import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { Alert, Field, inputClass } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { newId, sectionsFromTemplate, TEMPLATES, wordCount, type ThesisProjectData, type ThesisSection } from "@/lib/thesis-writer";
import type { Update } from "./Workspace";

export function TabStructure({ data, update, onNext }: { data: ThesisProjectData; update: Update; onNext: () => void }) {
  const [choosing, setChoosing] = useState(data.secs.length === 0);
  const [pending, setPending] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const written = data.secs.filter((s) => wordCount(data.text[s.id]) > 0).length;

  const apply = (key: string) => {
    update((d) => {
      const keep = new Map(d.secs.map((s) => [s.label.toLowerCase(), s.id]));
      d.template = key;
      d.secs = sectionsFromTemplate(key).map((s) => {
        // Si una sección con el mismo título ya tenía texto, se conserva.
        const old = keep.get(s.label.toLowerCase());
        return old ? { ...s, id: old } : s;
      });
      const ids = new Set(d.secs.map((s) => s.id));
      d.done = d.done.filter((x) => ids.has(x));
      for (const k of Object.keys(d.text)) if (!ids.has(k) && !d.text[k]?.trim()) delete d.text[k];
    });
    setChoosing(false);
    setPending(null);
  };

  const move = (i: number, dir: -1 | 1) =>
    update((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.secs.length) return;
      [d.secs[i], d.secs[j]] = [d.secs[j]!, d.secs[i]!];
    });

  if (choosing) {
    return (
      <Card className="p-5 sm:p-6">
        <h2 className="mb-1 font-display text-lg font-semibold text-ink">Elige una plantilla</h2>
        <p className="mb-4 text-sm text-ink-muted">Podrás agregar, quitar, renombrar y reordenar secciones después.</p>
        {data.secs.length > 0 && written > 0 && (
          <Alert tone="warn" title="Ya tienes texto escrito" className="mb-4">
            Al cambiar de plantilla se conserva el texto de las secciones que se llamen igual; el de las demás quedará guardado pero oculto.
          </Alert>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(TEMPLATES).map(([key, t]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPending(key)}
              className={cn("rounded-xl border p-4 text-left transition-colors", pending === key ? "border-brand-500 bg-brand-50" : "border-line hover:border-brand-200")}
            >
              <div className="flex items-center gap-2 font-medium text-ink">
                <span aria-hidden>{t.icon}</span> {t.name}
                {(key === "medica" || key === "patologia") && <Badge tone="brand">Medicina</Badge>}
              </div>
              <p className="mt-1 text-sm text-ink-muted">{t.desc}</p>
              <p className="mt-1 text-xs text-ink-muted">{t.secs.length ? `${t.secs.length} secciones` : "Sin secciones"}</p>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button disabled={!pending} onClick={() => pending && apply(pending)}>Usar plantilla</Button>
          {data.secs.length > 0 && <Button variant="secondary" onClick={() => setChoosing(false)}>Cancelar</Button>}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Estructura</h2>
            <p className="text-sm text-ink-muted">{data.template ? TEMPLATES[data.template]?.name : "Personalizada"} · {data.secs.length} secciones</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setChoosing(true)}>Cambiar plantilla</Button>
            <Button
              size="sm"
              onClick={() => {
                const sec: ThesisSection = { id: newId("sec"), tag: "", label: "Nueva sección", instr: "" };
                update((d) => void d.secs.push(sec));
                setEditing(sec.id);
              }}
            >
              <Plus className="size-4" aria-hidden /> Agregar sección
            </Button>
          </div>
        </div>
        <ol className="space-y-2">
          {data.secs.map((s, i) => {
            const wc = wordCount(data.text[s.id]);
            const done = data.done.includes(s.id);
            return (
              <li key={s.id} className="rounded-lg border border-line">
                <div className="flex items-center gap-2 p-2.5">
                  <span className="w-14 shrink-0 rounded bg-canvas px-1.5 py-0.5 text-center font-mono text-xs text-ink-muted">{s.tag || "—"}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{s.label}</span>
                  <span className="hidden text-xs text-ink-muted sm:inline">{done ? "✓ Lista" : wc ? `${wc} palabras` : "Pendiente"}</span>
                  <Button size="sm" variant="ghost" aria-label={`Subir ${s.label}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" aria-hidden /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Bajar ${s.label}`} disabled={i === data.secs.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" aria-hidden /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Editar ${s.label}`} onClick={() => setEditing(editing === s.id ? null : s.id)}><Pencil className="size-4" aria-hidden /></Button>
                  <DeleteButton label={s.label} hasText={wc > 0} onConfirm={() => update((d) => {
                    d.secs = d.secs.filter((x) => x.id !== s.id);
                    d.done = d.done.filter((x) => x !== s.id);
                    delete d.text[s.id];
                  })} />
                </div>
                {editing === s.id && (
                  <div className="grid gap-x-4 border-t border-line p-3 sm:grid-cols-[140px_1fr]">
                    <Field id={`tag-${s.id}`} label="Etiqueta">
                      <input id={`tag-${s.id}`} className={inputClass} value={s.tag} maxLength={40} onChange={(e) => update((d) => void (d.secs.find((x) => x.id === s.id)!.tag = e.target.value))} />
                    </Field>
                    <Field id={`label-${s.id}`} label="Título de la sección">
                      <input id={`label-${s.id}`} className={inputClass} value={s.label} maxLength={200} onChange={(e) => update((d) => void (d.secs.find((x) => x.id === s.id)!.label = e.target.value || "Sin título"))} />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field id={`instr-${s.id}`} label="Instrucciones de redacción" hint="Guían al asistente de IA y a ti al escribir.">
                        <textarea id={`instr-${s.id}`} className={inputClass.replace("h-11", "min-h-20 py-2")} value={s.instr} maxLength={3000} onChange={(e) => update((d) => void (d.secs.find((x) => x.id === s.id)!.instr = e.target.value))} />
                      </Field>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
      <div className="flex justify-end">
        <Button onClick={onNext} disabled={!data.secs.length}>Siguiente: redacción <ArrowRight className="size-4" aria-hidden /></Button>
      </div>
    </div>
  );
}

/** Borrado en dos clics (sin diálogos del navegador). */
export function DeleteButton({ label, hasText, onConfirm }: { label: string; hasText?: boolean; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="flex items-center gap-1">
      <Button size="sm" variant="secondary" className="text-risk" onClick={() => { onConfirm(); setArmed(false); }}>{hasText ? "Borrar con texto" : "Borrar"}</Button>
      <Button size="sm" variant="ghost" onClick={() => setArmed(false)}>No</Button>
    </span>
  ) : (
    <Button size="sm" variant="ghost" aria-label={`Eliminar ${label}`} onClick={() => setArmed(true)}><Trash2 className="size-4" aria-hidden /></Button>
  );
}
