"use client";

import { useState } from "react";
import { Download, Loader2, Pencil, Plus, Search } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { Alert, Field, inputClass } from "@/components/ui/form";
import { ApiError, lookupPaper } from "@/lib/api/client";
import { CITATION_STYLES, formatRef, formatRefParts, joinAuthors, newId, type CitationStyle, type RefType, type ThesisProjectData, type ThesisRef } from "@/lib/thesis-writer";
import { DeleteButton } from "./TabStructure";
import type { Update } from "./Workspace";

const TYPES: [RefType, string][] = [["articulo", "Artículo de revista"], ["libro", "Libro"], ["capitulo", "Capítulo de libro"], ["tesis", "Tesis"], ["web", "Sitio web"], ["informe", "Informe institucional"], ["otro", "Otro"]];
const blank = (): ThesisRef => ({ id: newId("ref"), tipo: "articulo", anio: "", autores: "", titulo: "", fuente: "", vols: "", doi: "" });

export function TabRefs({ data, update }: { data: ThesisProjectData; update: Update }) {
  const style = data.config.citas;
  const [form, setForm] = useState<ThesisRef | null>(null);
  const [lookup, setLookup] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "risk" | "ok"; text: string } | null>(null);
  const numeric = style === "Vancouver" || style === "IEEE";

  async function importId() {
    const v = lookup.trim();
    const id = /^\d{4,9}$/.test(v) ? { pmid: v } : { doi: v.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") };
    setBusy(true);
    setMsg(null);
    try {
      const r = await lookupPaper(id);
      if (data.refs.some((x) => (r.doi && x.doi.toLowerCase() === r.doi.toLowerCase()) || (r.pmid && x.pmid === r.pmid))) {
        setMsg({ tone: "risk", text: "Esa referencia ya está en tu lista." });
      } else {
        setForm({ ...blank(), autores: joinAuthors(r.authors), titulo: r.title, fuente: r.journal ?? "", anio: r.year ? String(r.year) : "", doi: r.doi ?? "", pmid: r.pmid ?? undefined });
        setLookup("");
        setMsg({ tone: "ok", text: `Encontrada en ${r.sources.join(" y ")}. Revisa los datos (volumen y páginas) y guárdala.` });
      }
    } catch (e) {
      setMsg({ tone: "risk", text: e instanceof ApiError ? e.message : "No se pudo buscar el identificador." });
    } finally {
      setBusy(false);
    }
  }

  function saveForm() {
    if (!form) return;
    if (!form.autores.trim() || !form.titulo.trim()) return setMsg({ tone: "risk", text: "Completa al menos autores y título." });
    update((d) => {
      const i = d.refs.findIndex((r) => r.id === form.id);
      if (i >= 0) d.refs[i] = form;
      else d.refs.push(form);
    });
    setForm(null);
    setMsg(null);
  }

  function exportTxt() {
    const lines = data.refs.map((r, i) => `${numeric ? `${i + 1}. ` : ""}${formatRef(r, style)}`);
    const blob = new Blob([`REFERENCIAS BIBLIOGRÁFICAS (${style})\n${data.config.titulo || ""}\n\n${lines.join("\n\n")}\n`], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "referencias.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const set = <K extends keyof ThesisRef>(k: K, v: ThesisRef[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Referencias</h2>
            <p className="text-sm text-ink-muted">{data.refs.length} referencias · {numeric ? "numeradas por orden de la lista" : "ordenadas como las agregues"}</p>
          </div>
          <label className="text-sm text-ink-muted">Formato{" "}
            <select className="h-10 rounded-lg border border-line bg-surface px-2 text-sm" value={style} onChange={(e) => update((d) => void (d.config.citas = e.target.value as CitationStyle))}>
              {CITATION_STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className={inputClass} placeholder="Importar por DOI (10.xxxx/…) o PMID (solo números)" value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => e.key === "Enter" && lookup.trim() && importId()} />
          <Button variant="secondary" disabled={!lookup.trim() || busy} onClick={importId}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />} Buscar
          </Button>
          <Button onClick={() => { setForm(blank()); setMsg(null); }}><Plus className="size-4" aria-hidden /> Manual</Button>
        </div>
        {msg && <Alert tone={msg.tone === "ok" ? "info" : "risk"} className="mt-3">{msg.text}</Alert>}
      </Card>

      {form && (
        <Card className="p-5 sm:p-6">
          <h3 className="mb-3 font-medium text-ink">{data.refs.some((r) => r.id === form.id) ? "Editar referencia" : "Nueva referencia"}</h3>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field id="r-tipo" label="Tipo">
              <select id="r-tipo" className={inputClass} value={form.tipo} onChange={(e) => set("tipo", e.target.value as RefType)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </Field>
            <Field id="r-anio" label="Año"><input id="r-anio" className={inputClass} value={form.anio} maxLength={20} onChange={(e) => set("anio", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field id="r-autores" label="Autores" hint="Separa con punto y coma: Pérez A; López B"><input id="r-autores" className={inputClass} value={form.autores} maxLength={2000} onChange={(e) => set("autores", e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field id="r-titulo" label="Título"><input id="r-titulo" className={inputClass} value={form.titulo} maxLength={1000} onChange={(e) => set("titulo", e.target.value)} /></Field></div>
            <Field id="r-fuente" label="Revista, editorial o institución"><input id="r-fuente" className={inputClass} value={form.fuente} maxLength={500} onChange={(e) => set("fuente", e.target.value)} /></Field>
            <Field id="r-vols" label="Volumen(número):páginas"><input id="r-vols" className={inputClass} value={form.vols} maxLength={200} placeholder="15(2):45-68" onChange={(e) => set("vols", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field id="r-doi" label="DOI o URL"><input id="r-doi" className={inputClass} value={form.doi} maxLength={500} onChange={(e) => set("doi", e.target.value)} /></Field></div>
          </div>
          <p className="mb-3 rounded-lg bg-canvas p-3 text-sm text-ink"><span className="text-ink-muted">Vista previa ({style}): </span>{formatRefParts(form, style).map((p, i) => (p.italic ? <em key={i}>{p.text}</em> : <span key={i}>{p.text}</span>))}</p>
          <div className="flex gap-2">
            <Button onClick={saveForm}>Guardar referencia</Button>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button>
          </div>
        </Card>
      )}

      <Card className="p-2 sm:p-3">
        {data.refs.length === 0 ? (
          <EmptyState title="Sin referencias todavía" description="Impórtalas por DOI o PMID, o agrégalas a mano. Si creaste la tesis desde un tema evaluado, aquí aparecen las de PubMed." />
        ) : (
          <ol className="divide-y divide-line">
            {data.refs.map((r, i) => (
              <li key={r.id} className="flex items-start gap-3 p-3">
                <span className="w-7 shrink-0 text-right text-sm text-ink-muted">{numeric ? `${i + 1}.` : "•"}</span>
                <p className="min-w-0 flex-1 break-words text-sm text-ink">{formatRefParts(r, style).map((p, k) => (p.italic ? <em key={k}>{p.text}</em> : <span key={k}>{p.text}</span>))}</p>
                <Button size="sm" variant="ghost" aria-label="Editar referencia" onClick={() => { setForm({ ...r }); setMsg(null); }}><Pencil className="size-4" aria-hidden /></Button>
                <DeleteButton label="referencia" onConfirm={() => update((d) => void (d.refs = d.refs.filter((x) => x.id !== r.id)))} />
              </li>
            ))}
          </ol>
        )}
      </Card>
      {data.refs.length > 0 && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={exportTxt}><Download className="size-4" aria-hidden /> Descargar referencias (.txt)</Button>
        </div>
      )}
    </div>
  );
}
