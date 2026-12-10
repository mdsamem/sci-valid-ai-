"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import type { ThesisStatus } from "@/types/thesis";

const STEPS = ["Estructurando la pregunta (PICO)", "Buscando literatura en PubMed", "Evaluando criterios FINER, factibilidad y metodología", "Calculando el veredicto"];

/** Consulta el estado cada 3 s; al terminar, recarga la página para mostrar el reporte. */
export function ThesisProgress({ id, initialStatus, initialError }: { id: string; initialStatus: ThesisStatus; initialError: string | null }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [error, setError] = useState(initialError);
  const [tick, setTick] = useState(0);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (status === "COMPLETED" || status === "FAILED") return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/thesis/${encodeURIComponent(id)}/status`, { headers: { Accept: "application/json" }, cache: "no-store" });
        if (res.ok) {
          const body = (await res.json()) as { status: ThesisStatus; errorMessage: string | null };
          setStatus(body.status);
          setError(body.errorMessage);
          if (body.status === "COMPLETED") router.refresh();
        }
      } finally {
        setTick((n) => n + 1);
      }
    }, 3000);
    return () => clearTimeout(t);
  }, [id, status, tick, router]);

  async function retry() {
    setRetrying(true);
    const res = await fetch(`/api/thesis/${encodeURIComponent(id)}/retry`, { method: "POST", headers: { Accept: "application/json" } });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setRetrying(false);
    if (res.ok) {
      setError(null);
      setStatus("QUEUED");
    } else setError(body?.error ?? "No se pudo reintentar.");
  }

  if (status === "FAILED") {
    return (
      <Alert tone="risk" title="La evaluación no pudo completarse">
        <p>{error ?? "Ocurrió un error."}</p>
        <div className="mt-3">
          <Button size="sm" onClick={retry} disabled={retrying}>{retrying ? "Reintentando…" : "Reintentar"}</Button>
        </div>
      </Alert>
    );
  }

  const active = Math.min(STEPS.length - 1, Math.floor(tick / 12)); // aproximación visual, ~36 s por etapa
  return (
    <Card className="p-5 sm:p-8">
      <p className="mb-4 flex items-center gap-2 font-medium text-ink">
        <Loader2 className="size-4 animate-spin text-brand-600" aria-hidden /> Evaluando tu tema… (1 a 3 minutos)
      </p>
      <ol className="space-y-2 text-sm" aria-live="polite">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= active ? "text-ink" : "text-ink-muted"}>
            {i < active ? "✓ " : i === active ? "• " : "○ "}
            {s}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-ink-muted">Puedes salir de esta página; la evaluación sigue en segundo plano y aparecerá en tu lista.</p>
    </Card>
  );
}
