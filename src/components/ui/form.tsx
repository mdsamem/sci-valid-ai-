import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-11 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink placeholder:text-ink-muted/70 sm:text-sm " +
  "focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-canvas " +
  "aria-[invalid=true]:border-risk aria-[invalid=true]:ring-risk-soft";

/** Etiqueta + control + ayuda + error, con ids enlazados para lectores de pantalla. */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label} {optional && <span className="font-normal text-ink-muted">(optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 text-sm text-risk">
          <XCircle className="size-3.5 shrink-0" aria-hidden /> {error}
        </p>
      ) : (
        hint && <p id={`${id}-hint`} className="text-xs text-ink-muted">{hint}</p>
      )}
    </div>
  );
}

/** aria-* para un control con Field. */
export const describedBy = (id: string, error?: string, hint?: string) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
});

type AlertTone = "info" | "ok" | "warn" | "risk";
const alertStyle: Record<AlertTone, { box: string; icon: typeof Info }> = {
  info: { box: "border-brand-200 bg-brand-50 text-brand-700", icon: Info },
  ok: { box: "border-ok/25 bg-ok-soft text-ok", icon: CheckCircle2 },
  warn: { box: "border-warn/25 bg-warn-soft text-warn", icon: AlertTriangle },
  risk: { box: "border-risk/25 bg-risk-soft text-risk", icon: XCircle },
};

export function Alert({ tone = "info", title, children, className }: { tone?: AlertTone; title?: string; children?: ReactNode; className?: string }) {
  const { box, icon: Icon } = alertStyle[tone];
  return (
    <div role={tone === "risk" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", box, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
    </div>
  );
}
