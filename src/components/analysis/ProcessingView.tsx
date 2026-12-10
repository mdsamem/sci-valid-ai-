"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, CircleSlash, Loader2, XCircle } from "lucide-react";
import { Button, ButtonLink, Card, ProgressBar } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { ANALYSIS_STEPS, type StepStatus } from "@/types/analysis";
import { useAnalysisStatus } from "./useAnalysisStatus";
import { ApiError, retryAnalysis } from "@/lib/api/client";

const ICON: Record<StepStatus, { icon: typeof Circle; className: string; label: string }> = {
  PENDING: { icon: Circle, className: "text-line", label: "Pending" },
  RUNNING: { icon: Loader2, className: "animate-spin text-brand-600", label: "In progress" },
  DONE: { icon: CheckCircle2, className: "text-ok", label: "Done" },
  SKIPPED: { icon: CircleSlash, className: "text-na", label: "Skipped" },
  FAILED: { icon: XCircle, className: "text-risk", label: "Failed" },
};

const REDIRECT_MS = 1500;

export function ProcessingView({ id, demo, reportHref }: { id: string; demo: boolean; reportHref: string }) {
  const router = useRouter();
  const { data, error, retry } = useAnalysisStatus(id, demo);
  const finished = data?.steps.filter((s) => s.status === "DONE" || s.status === "SKIPPED").length ?? 0;
  const pct = Math.round((finished / ANALYSIS_STEPS.length) * 100);
  const completed = data?.status === "COMPLETED";
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const onRetry = async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      await retryAnalysis(id);
      retry(); // vuelve a consultar el estado
    } catch (e) {
      setRetryError(e instanceof ApiError ? e.message : "Could not retry the analysis.");
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    if (!completed) return;
    const t = setTimeout(() => router.push(reportHref), REDIRECT_MS);
    return () => clearTimeout(t);
  }, [completed, reportHref, router]);

  return (
    <Card className="p-5 sm:p-8">
      <div className="mb-6 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="font-medium text-ink">{completed ? "Report ready" : data?.status === "FAILED" ? "Analysis failed" : "Working…"}</span>
          <span className="text-ink-muted">{pct}%</span>
        </div>
        <ProgressBar value={pct} tone={data?.status === "FAILED" ? "risk" : "ok"} label="Analysis progress" />
      </div>

      <ol className="space-y-1" aria-live="polite">
        {ANALYSIS_STEPS.map((step, i) => {
          const s = data?.steps.find((x) => x.key === step.key);
          const status: StepStatus = s?.status ?? "PENDING";
          const { icon: Icon, className, label } = ICON[status];
          return (
            <li
              key={step.key}
              data-status={status}
              className={cn("flex items-start gap-3 rounded-lg px-3 py-2.5", status === "RUNNING" && "bg-brand-50")}
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", className)} aria-hidden />
              <div className="min-w-0">
                <p className={cn("text-sm font-medium", status === "PENDING" ? "text-ink-muted" : "text-ink")}>
                  <span className="mr-2 font-mono text-xs text-ink-muted">{i + 1}.</span>
                  {step.label}
                  <span className="sr-only"> — {label}</span>
                </p>
                {s?.message && <p className="text-xs text-ink-muted">{s.message}</p>}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 space-y-3">
        {error && (
          <Alert tone={error.code === "not_implemented" ? "warn" : "risk"} title="Can't get the analysis status">
            <p>{error.message}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={retry}>Retry</Button>
              <ButtonLink size="sm" variant="ghost" href="/dashboard">Back to dashboard</ButtonLink>
            </div>
          </Alert>
        )}
        {data?.status === "FAILED" && (
          <Alert tone="risk" title="The analysis could not be completed">
            <p>{data.errorMessage ?? "Please try again."}</p>
            {!demo && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button size="sm" onClick={onRetry} disabled={retrying}>{retrying ? "Retrying…" : "Retry analysis"}</Button>
                <span className="text-xs">Completed steps are kept.</span>
              </div>
            )}
            {retryError && <p className="mt-2 text-sm">{retryError}</p>}
          </Alert>
        )}
        {completed && (
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href={reportHref}>View report</ButtonLink>
            <span className="text-sm text-ink-muted">Opening the report…</span>
          </div>
        )}
      </div>
    </Card>
  );
}
