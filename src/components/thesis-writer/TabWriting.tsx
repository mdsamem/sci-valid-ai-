"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, CheckCircle2, Circle, Italic, Loader2, Quote, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { Alert, inputClass } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { formatRef, wordCount, type ThesisProjectData } from "@/lib/thesis-writer";
import { getDraft, requestDraft, type DraftState } from "./api";
import type { Update } from "./Workspace";

type Props = { id: string; data: ThesisProjectData; update: Update; flush: () => Promise<boolean>; goStructure: () => void };

export function TabWriting({ id, data, update, flush, goStructure }: Props) {
  const [current, setCurrent] = useState<string | null>(data.secs.find((s) => !data.done.includes(s.id))?.id ?? data.secs[0]?.id ?? null);
  const sec = data.secs.find((s) => s.id === current) ?? null;
  const ta = useRef<HTMLTextAreaElement>(null);

  if (!data.secs.length) {
    return (
      <Card className="p-6 text-center">
        <p className="mb-3 text-sm text-ink-muted">Primero elige una plantilla o crea las secciones de tu tesis.</p>
        <Button onClick={goStructure}>Ir a Estructura</Button>
      </Card>
    );
  }

  const text = sec ? data.text[sec.id] ?? "" : "";
  const setText = (v: string) => sec && update((d) => void (d.text[sec.id] = v));
  const wrap = (mark: string) => {
    const el = ta.current;
    if (!el || !sec) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const sel = value.slice(a, b) || "texto";
    const next = value.slice(0, a) + mark + sel + mark + value.slice(b);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + mark.length, a + mark.length + sel.length);
    });
  };
  const insert = (t: string) => {
    const el = ta.current;
    if (!el || !sec) return;
    const pos = el.selectionStart;
    setText(el.value.slice(0, pos) + t + el.value.slice(pos));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos + t.length, pos + t.length);
    });
  };
  const numeric = data.config.citas === "Vancouver" || data.config.citas === "IEEE";

  return (
    <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
      <Card className="h-fit p-2">
        <ol className="space-y-0.5">
          {data.secs.map((s) => {
            const wc = wordCount(data.text[s.id]);
            const done = data.done.includes(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setCurrent(s.id)}
                  aria-current={s.id === current ? "true" : undefined}
                  className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm", s.id === current ? "bg-brand-50 text-ink" : "text-ink-muted hover:bg-canvas")}
                >
                  {done ? <CheckCircle2 className="size-4 shrink-0 text-ok" aria-label="Lista" /> : <Circle className={cn("size-4 shrink-0", wc ? "text-warn" : "text-line")} aria-hidden />}
                  <span className="min-w-0 flex-1 truncate">{s.tag && s.tag !== "OPT" ? `${s.tag}. ` : ""}{s.label}</span>
                  {wc > 0 && <span className="text-xs">{wc}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </Card>

      {sec && (
        <div className="min-w-0 space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-ink">
                {sec.tag && sec.tag !== "OPT" && <Badge tone="brand" className="mr-2 align-middle">{sec.tag}</Badge>}
                {sec.label}
              </h2>
              <Button
                size="sm"
                variant={data.done.includes(sec.id) ? "secondary" : "primary"}
                onClick={() => update((d) => void (d.done = d.done.includes(sec.id) ? d.done.filter((x) => x !== sec.id) : [...d.done, sec.id]))}
              >
                <CheckCircle2 className="size-4" aria-hidden /> {data.done.includes(sec.id) ? "Desmarcar" : "Marcar como lista"}
              </Button>
            </div>
            {sec.instr && (
              <div className="mb-4 rounded-lg border-l-4 border-brand-500 bg-brand-50 p-3 text-sm text-ink">
                <span className="font-medium">Qué incluir: </span>
                {sec.instr}
              </div>
            )}
            {sec.tag.toUpperCase() === "PORTADA" ? (
              <p className="text-sm text-ink-muted">La portada se genera sola al exportar a Word con los datos de “Mi tesis”. No necesitas escribir aquí.</p>
            ) : (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => wrap("**")} aria-label="Negrita"><Bold className="size-4" aria-hidden /></Button>
                  <Button size="sm" variant="ghost" onClick={() => wrap("_")} aria-label="Cursiva"><Italic className="size-4" aria-hidden /></Button>
                  {data.refs.length > 0 && (
                    <label className="ml-1 inline-flex items-center gap-1 text-sm text-ink-muted">
                      <Quote className="size-4" aria-hidden />
                      <select
                        className="h-8 max-w-56 rounded-lg border border-line bg-surface px-2 text-sm"
                        value=""
                        onChange={(e) => {
                          const i = Number(e.target.value);
                          const r = data.refs[i];
                          if (!r) return;
                          insert(numeric ? `[${i + 1}]` : ` (${r.autores.split(/[;,]/)[0]?.trim() || "Autor"}, ${r.anio || "s.f."})`);
                        }}
                      >
                        <option value="">Insertar cita…</option>
                        {data.refs.map((r, i) => (
                          <option key={r.id} value={i}>[{i + 1}] {formatRef(r, data.config.citas).slice(0, 70)}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <span className="ml-auto text-xs text-ink-muted">{wordCount(text).toLocaleString("es-MX")} palabras</span>
                </div>
                <textarea
                  ref={ta}
                  aria-label={`Texto de ${sec.label}`}
                  className={inputClass.replace("h-11", "min-h-[420px] py-3 leading-relaxed")}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Escribe aquí. Separa los párrafos con una línea en blanco. **negrita**, _cursiva_."
                />
              </>
            )}
          </Card>
          {sec.tag.toUpperCase() !== "PORTADA" && (
            <AiDraft key={sec.id} projectId={id} sectionId={sec.id} flush={flush} onInsert={(t, mode) => setText(mode === "replace" || !text.trim() ? t : `${text.trimEnd()}\n\n${t}`)} />
          )}
        </div>
      )}
    </div>
  );
}

function AiDraft({ projectId, sectionId, flush, onInsert }: { projectId: string; sectionId: string; flush: () => Promise<boolean>; onInsert: (t: string, mode: "append" | "replace") => void }) {
  const [length, setLength] = useState("media");
  const [tone, setTone] = useState("formal");
  const [points, setPoints] = useState("");
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!draft || draft.status === "COMPLETED" || draft.status === "FAILED") return;
    const t = setTimeout(async () => {
      try {
        setDraft(await getDraft(draft.id));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al consultar el borrador.");
        setDraft(null);
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [draft]);

  const running = busy || (!!draft && (draft.status === "QUEUED" || draft.status === "PROCESSING"));
  const sel = "h-10 rounded-lg border border-line bg-surface px-2 text-sm";

  return (
    <Card className="p-5 sm:p-6">
      <h3 className="mb-1 flex items-center gap-2 font-medium text-ink"><Sparkles className="size-4 text-brand-600" aria-hidden /> Borrador con IA</h3>
      <p className="mb-3 text-sm text-ink-muted">Claude redacta un borrador con los datos de tu tesis. No inventa referencias: cita solo las de tu lista o deja marcas <code>[CITAR: …]</code> y <code>[DATO: …]</code> para que las completes.</p>
      <div className="grid gap-3 sm:grid-cols-[auto_auto_1fr]">
        <label className="text-sm text-ink-muted">Extensión{" "}
          <select className={sel} value={length} onChange={(e) => setLength(e.target.value)}>
            <option value="breve">Breve (150–200)</option>
            <option value="media">Media (300–500)</option>
            <option value="extensa">Extensa (600–900)</option>
          </select>
        </label>
        <label className="text-sm text-ink-muted">Tono{" "}
          <select className={sel} value={tone} onChange={(e) => setTone(e.target.value)}>
            <option value="formal">Formal y académico</option>
            <option value="tecnico">Técnico</option>
            <option value="descriptivo">Descriptivo y claro</option>
          </select>
        </label>
        <input className={inputClass.replace("h-11", "h-10")} placeholder="Puntos clave a incluir (opcional)" maxLength={1500} value={points} onChange={(e) => setPoints(e.target.value)} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={running}
          onClick={async () => {
            setBusy(true);
            setError(null);
            setDraft(null);
            try {
              if (!(await flush())) throw new Error("No se pudo guardar la tesis antes de pedir el borrador.");
              const { id } = await requestDraft(projectId, { sectionId, length, tone, points });
              setDraft({ id, status: "QUEUED", text: null, notes: null, errorMessage: null });
            } catch (e) {
              setError(e instanceof Error ? e.message : "No se pudo pedir el borrador.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {running ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
          {running ? "Redactando… (15–60 s)" : "Generar borrador"}
        </Button>
      </div>
      {error && <Alert tone="risk" title="No se pudo generar" className="mt-3">{error}</Alert>}
      {draft?.status === "FAILED" && <Alert tone="risk" title="No se pudo generar" className="mt-3">{draft.errorMessage}</Alert>}
      {draft?.status === "COMPLETED" && draft.text && (
        <div className="mt-4 rounded-lg border border-line bg-canvas p-4">
          <div className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-ink">{draft.text}</div>
          {draft.notes && draft.notes.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-ink-muted">{draft.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { onInsert(draft.text!, "append"); setDraft(null); }}>Insertar al final</Button>
            <Button size="sm" variant="secondary" onClick={() => { onInsert(draft.text!, "replace"); setDraft(null); }}>Reemplazar el texto</Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Descartar</Button>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Revisa y corrige el borrador: es un punto de partida, no texto final.</p>
        </div>
      )}
    </Card>
  );
}
