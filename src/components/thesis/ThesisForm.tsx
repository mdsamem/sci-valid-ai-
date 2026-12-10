"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Alert, Field, inputClass } from "@/components/ui/form";
import { THESIS_DESIGNS } from "@/types/thesis";

const MAX_MB = 4;
const textarea = inputClass.replace("h-11", "min-h-24 py-2");

export function ThesisForm({ aiConnected }: { aiConnected: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const file = form.get("protocol");
    if (file instanceof File && file.size > MAX_MB * 1024 * 1024) {
      setError(`El protocolo supera ${MAX_MB} MB. Sube una versión sin imágenes o expórtala a PDF.`);
      return;
    }
    if (file instanceof File && file.size === 0) form.delete("protocol");
    setBusy(true);
    try {
      const res = await fetch("/api/thesis", { method: "POST", body: form, headers: { Accept: "application/json" } });
      const body = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!res.ok || !body?.id) throw new Error(body?.error ?? `No se pudo enviar (${res.status}).`);
      router.push(`/thesis/${body.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el formulario.");
      setBusy(false);
    }
  }

  return (
    <Card className="p-5 sm:p-8">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {!aiConnected && (
          <Alert tone="warn" title="Sin modelo de IA">
            No hay un modelo de IA conectado en el servidor; la evaluación no podrá completarse hasta configurarlo.
          </Alert>
        )}
        <Field id="title" label="Título del tema" hint="Como lo registrarías ante el comité.">
          <input id="title" name="title" required minLength={10} maxLength={300} className={inputClass} placeholder="Ej. Expresión de PD-L1 en carcinoma gástrico y su relación con el estadio" />
        </Field>
        <Field id="question" label="Pregunta de investigación" hint="¿Qué quieres responder exactamente?">
          <textarea id="question" name="question" required minLength={15} maxLength={1500} className={textarea} />
        </Field>
        <Field id="objective" label="Objetivo general">
          <textarea id="objective" name="objective" required minLength={15} maxLength={1500} className={textarea} />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="population" label="Población o muestra (opcional)" hint="Ej. Biopsias gástricas 2019-2024 del archivo del servicio.">
            <input id="population" name="population" maxLength={800} className={inputClass} />
          </Field>
          <Field id="design" label="Diseño propuesto (opcional)">
            <select id="design" name="design" className={inputClass} defaultValue="">
              <option value="">Selecciona…</option>
              {THESIS_DESIGNS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field id="setting" label="Hospital o servicio (opcional)">
            <input id="setting" name="setting" maxLength={300} className={inputClass} />
          </Field>
          <Field id="expectedSample" label="Tamaño de muestra estimado (opcional)" hint="Ej. Unos 120 casos al año.">
            <input id="expectedSample" name="expectedSample" maxLength={200} className={inputClass} />
          </Field>
          <Field id="timeframe" label="Tiempo disponible (opcional)" hint="Ej. 18 meses hasta la entrega.">
            <input id="timeframe" name="timeframe" maxLength={200} className={inputClass} />
          </Field>
          <Field id="specialty" label="Especialidad (opcional)">
            <input id="specialty" name="specialty" maxLength={100} className={inputClass} defaultValue="Anatomía Patológica" />
          </Field>
        </div>

        <Field id="protocol" label="Protocolo completo (opcional)" hint={`PDF o Word (.docx), máximo ${MAX_MB} MB. Si lo subes, se evalúa el documento completo. No incluyas datos que identifiquen pacientes.`}>
          <label htmlFor="protocol" className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line px-4 py-3 text-sm text-ink-muted hover:border-brand-200 hover:bg-brand-50">
            <FileUp className="size-5 shrink-0 text-brand-600" aria-hidden />
            <span className="truncate">{fileName ?? "Elegir archivo…"}</span>
          </label>
          <input
            id="protocol"
            name="protocol"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
          />
        </Field>

        {error && <Alert tone="risk" title="No se pudo enviar">{error}</Alert>}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {busy ? "Enviando…" : "Evaluar tema"}
          </Button>
          <span className="text-xs text-ink-muted">La evaluación tarda de 1 a 3 minutos.</span>
        </div>
      </form>
    </Card>
  );
}
