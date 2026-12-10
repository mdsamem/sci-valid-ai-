"use client";

import { ArrowRight } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Field, inputClass } from "@/components/ui/form";
import { CITATION_STYLES, type ThesisConfig, type ThesisProjectData } from "@/lib/thesis-writer";
import type { Update } from "./Workspace";

const textarea = inputClass.replace("h-11", "min-h-28 py-2");
const ENFOQUES = ["Cuantitativo", "Cualitativo", "Mixto"];
const TIPOS = ["Descriptivo", "Correlacional", "Explicativo", "Exploratorio", "Aplicado", "Analítico"];
const DISENIOS = ["No experimental", "Experimental", "Cuasi-experimental", "Transversal", "Longitudinal", "Cohorte retrospectiva", "Cohorte prospectiva", "Casos y controles", "Prueba diagnóstica", "Serie de casos", "Ensayo clínico", "Investigación-acción", "Revisión sistemática"];

export function TabConfig({ data, update, onNext }: { data: ThesisProjectData; update: Update; onNext: () => void }) {
  const c = data.config;
  const set = <K extends keyof ThesisConfig>(k: K) => (v: ThesisConfig[K]) => update((d) => void (d.config[k] = v));
  const text = (k: keyof ThesisConfig, label: string, o: { hint?: string; placeholder?: string; max?: number } = {}) => (
    <Field id={`c-${k}`} label={label} hint={o.hint}>
      <input id={`c-${k}`} className={inputClass} value={String(c[k] ?? "")} maxLength={o.max ?? 300} placeholder={o.placeholder} onChange={(e) => set(k)(e.target.value as never)} />
    </Field>
  );
  const select = (k: "enfoque" | "tipo" | "disenio", label: string, options: string[]) => (
    <Field id={`c-${k}`} label={label}>
      <>
        <input id={`c-${k}`} list={`dl-${k}`} className={inputClass} value={c[k]} maxLength={80} placeholder="Selecciona o escribe…" onChange={(e) => set(k)(e.target.value)} />
        <datalist id={`dl-${k}`}>{options.map((o) => <option key={o} value={o} />)}</datalist>
      </>
    </Field>
  );
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 font-display text-lg font-semibold text-ink">Datos de la tesis</h2>
        <div className="grid gap-x-5 sm:grid-cols-2">
          <div className="sm:col-span-2">{text("titulo", "Título de la tesis", { max: 400 })}</div>
          {text("autor", "Autor(a) / tesista")}
          {text("director", "Director(a) o asesor(a) de tesis")}
          {text("inst", "Institución o sede", { placeholder: "Hospital General León" })}
          {text("facultad", "Facultad, división o servicio")}
          {text("carrera", "Carrera o especialidad", { placeholder: "Especialidad en Anatomía Patológica" })}
          {text("ciudad", "Ciudad")}
          {text("anio", "Año", { max: 20 })}
          <Field id="c-citas" label="Formato de citas" hint="Vancouver es el habitual en ciencias de la salud.">
            <select id="c-citas" className={inputClass} value={c.citas} onChange={(e) => set("citas")(e.target.value as ThesisConfig["citas"])}>
              {CITATION_STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          {select("enfoque", "Enfoque", ENFOQUES)}
          {select("tipo", "Tipo de investigación", TIPOS)}
          {select("disenio", "Diseño", DISENIOS)}
          {text("keywords", "Palabras clave", { hint: "Separadas por punto y coma. De preferencia términos MeSH/DeCS.", max: 500 })}
        </div>
        <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="size-4" checked={c.logo} onChange={(e) => set("logo")(e.target.checked)} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/anatomia-patologica-hgl.jpg" alt="" className="size-12 rounded-full" />
          <span className="text-sm text-ink">Incluir el logo de <strong>Anatomía Patológica · Hospital General León</strong> en la portada del Word</span>
        </label>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="mb-1 font-display text-lg font-semibold text-ink">Resumen y abstract</h2>
        <p className="mb-4 text-sm text-ink-muted">Conviene redactarlos al final. Si tu estructura tiene una sección de resumen, se colocarán ahí al exportar.</p>
        <Field id="c-resumen" label="Resumen">
          <textarea id="c-resumen" className={textarea} rows={6} maxLength={8000} value={c.resumen} onChange={(e) => set("resumen")(e.target.value)} />
        </Field>
        <Field id="c-abstract" label="Abstract (inglés)">
          <textarea id="c-abstract" className={textarea} rows={6} maxLength={8000} value={c.abstract} onChange={(e) => set("abstract")(e.target.value)} />
        </Field>
      </Card>
      <div className="flex justify-end">
        <Button onClick={onNext}>Siguiente: estructura <ArrowRight className="size-4" aria-hidden /></Button>
      </div>
    </div>
  );
}
