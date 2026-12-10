"use client";

// Espacio de redacción de tesis (TesisLab Pro integrado en SCI·VALID).
// Estado completo en el navegador + guardado automático en la cuenta con control de versión.
import { useCallback, useEffect, useRef, useState } from "react";
import { BookMarked, CheckCircle2, Download, FileText, LayoutList, PenLine, Settings2 } from "lucide-react";
import { Button, Card, ProgressBar } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { progress, type ThesisProjectData } from "@/lib/thesis-writer";
import { saveProject, WriterError } from "./api";
import { TabConfig } from "./TabConfig";
import { TabExport } from "./TabExport";
import { TabRefs } from "./TabRefs";
import { TabStructure } from "./TabStructure";
import { TabWriting } from "./TabWriting";

export type Update = (fn: (d: ThesisProjectData) => void) => void;
type Tab = "config" | "estructura" | "redaccion" | "referencias" | "exportar";
type SaveState = { kind: "saved" } | { kind: "dirty" } | { kind: "saving" } | { kind: "error"; message: string } | { kind: "conflict" };

export function Workspace({ id, initial, initialVersion }: { id: string; initial: ThesisProjectData; initialVersion: number }) {
  const [data, setData] = useState<ThesisProjectData>(initial);
  const [tab, setTab] = useState<Tab>(initial.secs.length ? "redaccion" : initial.config.titulo ? "estructura" : "config");
  const [save, setSave] = useState<SaveState>({ kind: "saved" });
  const version = useRef(initialVersion);
  const latest = useRef(data);
  const saving = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  latest.current = data;

  const persist = useCallback(async (): Promise<boolean> => {
    if (saving.current) await saving.current;
    const snapshot = latest.current;
    setSave({ kind: "saving" });
    saving.current = (async () => {
      try {
        const r = await saveProject(id, snapshot, version.current);
        version.current = r.version;
        setSave(latest.current === snapshot ? { kind: "saved" } : { kind: "dirty" });
        return true;
      } catch (e) {
        if (e instanceof WriterError && e.status === 409) setSave({ kind: "conflict" });
        else setSave({ kind: "error", message: e instanceof Error ? e.message : "No se pudo guardar." });
        return false;
      } finally {
        saving.current = null;
      }
    })();
    return saving.current;
  }, [id]);

  /** Guarda ya (antes de pedir un borrador o exportar). */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    return persist();
  }, [persist]);

  const update: Update = useCallback(
    (fn) => {
      setData((prev) => {
        const next = structuredClone(prev);
        fn(next);
        return next;
      });
      setSave((s) => (s.kind === "conflict" ? s : { kind: "dirty" }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void persist(), 1200);
    },
    [persist],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (timer.current || saving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const p = progress(data);
  const tabs: { key: Tab; label: string; icon: React.ReactNode; badge?: string }[] = [
    { key: "config", label: "Mi tesis", icon: <Settings2 className="size-4" aria-hidden /> },
    { key: "estructura", label: "Estructura", icon: <LayoutList className="size-4" aria-hidden />, badge: data.secs.length ? String(data.secs.length) : undefined },
    { key: "redaccion", label: "Redacción", icon: <PenLine className="size-4" aria-hidden />, badge: p.total ? `${p.done}/${p.total}` : undefined },
    { key: "referencias", label: "Referencias", icon: <BookMarked className="size-4" aria-hidden />, badge: p.refs ? String(p.refs) : undefined },
    { key: "exportar", label: "Exportar", icon: <FileText className="size-4" aria-hidden /> },
  ];

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-ink">Progreso: {p.pct}%</span>
              <span className="text-ink-muted">
                {p.done} de {p.total} secciones listas · {p.words.toLocaleString("es-MX")} palabras · {p.refs} referencias
              </span>
            </div>
            <ProgressBar value={p.pct} tone={p.pct >= 100 ? "ok" : "warn"} label="Progreso de la tesis" />
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <SaveIndicator state={save} onRetry={() => void flush()} />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (await flush()) window.location.href = `/api/thesis-projects/${encodeURIComponent(id)}/export`;
              }}
            >
              <Download className="size-4" aria-hidden /> Word
            </Button>
          </div>
        </div>
      </Card>

      {save.kind === "conflict" && (
        <Alert tone="risk" title="Hay una versión más reciente">
          Esta tesis se modificó en otra pestaña o en otro equipo. Para no perder cambios, copia lo que escribiste en esta pestaña y{" "}
          <button className="underline" onClick={() => window.location.reload()}>recarga la página</button>.
        </Alert>
      )}

      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1" aria-label="Pasos de la tesis">
        {tabs.map((t, i) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
              tab === t.key ? "bg-brand-700 text-white" : "text-ink-muted hover:bg-brand-50 hover:text-ink",
            )}
          >
            <span className="hidden text-xs opacity-70 sm:inline">{i + 1}</span>
            {t.icon}
            {t.label}
            {t.badge && <span className={cn("rounded-full px-1.5 text-xs", tab === t.key ? "bg-white/20" : "bg-canvas")}>{t.badge}</span>}
          </button>
        ))}
      </nav>

      {tab === "config" && <TabConfig data={data} update={update} onNext={() => setTab("estructura")} />}
      {tab === "estructura" && <TabStructure data={data} update={update} onNext={() => setTab("redaccion")} />}
      {tab === "redaccion" && <TabWriting id={id} data={data} update={update} flush={flush} goStructure={() => setTab("estructura")} />}
      {tab === "referencias" && <TabRefs data={data} update={update} />}
      {tab === "exportar" && <TabExport id={id} data={data} flush={flush} />}
    </div>
  );
}

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state.kind === "saved") return <span className="inline-flex items-center gap-1 text-xs text-ok"><CheckCircle2 className="size-3.5" aria-hidden /> Guardado</span>;
  if (state.kind === "saving") return <span className="text-xs text-ink-muted">Guardando…</span>;
  if (state.kind === "dirty") return <span className="text-xs text-ink-muted">Cambios sin guardar…</span>;
  if (state.kind === "conflict") return <span className="text-xs text-risk">Conflicto de versión</span>;
  return (
    <span className="text-xs text-risk">
      {state.message} <button className="underline" onClick={onRetry}>Reintentar</button>
    </span>
  );
}
