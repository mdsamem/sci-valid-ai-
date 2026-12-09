// Primitivas de UI. Sin estado: válidas en Server Components.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/format";

// ── Button ─────────────────────────────────────────────────────
type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const buttonVariant: Record<Variant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-900",
  secondary: "border border-line bg-surface text-ink hover:border-brand-200 hover:bg-brand-50",
  ghost: "text-brand-700 hover:bg-brand-50",
};
const buttonSize: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(buttonBase, buttonVariant[variant], buttonSize[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

// ── Card ───────────────────────────────────────────────────────
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  icon,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        {icon && <span className="mt-0.5 text-brand-600" aria-hidden>{icon}</span>}
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

// ── Badge ──────────────────────────────────────────────────────
type BadgeTone = Tone | "brand" | "neutral" | "demo";
const badgeTone: Record<BadgeTone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  risk: "bg-risk-soft text-risk",
  na: "bg-na-soft text-na",
  brand: "bg-brand-50 text-brand-700",
  neutral: "bg-canvas text-ink-muted border border-line",
  demo: "bg-demo-soft text-demo",
};

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", badgeTone[tone], className)}
      {...props}
    />
  );
}

// ── Status (semáforo accesible: icono + texto, nunca solo color) ──
const statusIcon: Record<Tone, typeof CheckCircle2> = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  risk: XCircle,
  na: CircleSlash,
};

export function StatusPill({ tone, label }: { tone: Tone; label: string }) {
  const Icon = statusIcon[tone];
  return (
    <Badge tone={tone}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </Badge>
  );
}

// ── ProgressBar ────────────────────────────────────────────────
const barTone: Record<Tone, string> = { ok: "bg-ok", warn: "bg-warn", risk: "bg-risk", na: "bg-na" };

export function ProgressBar({ value, tone, label }: { value: number | null; tone: Tone; label: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      aria-valuetext={value == null ? "Not assessable" : `${value} out of 100`}
      className="h-2 w-full overflow-hidden rounded-full bg-canvas"
    >
      {value != null && <div className={cn("h-full rounded-full", barTone[tone])} style={{ width: `${value}%` }} />}
    </div>
  );
}

// ── Estados ────────────────────────────────────────────────────
export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 rounded-full bg-brand-50 p-3 text-brand-600" aria-hidden>{icon}</div>}
      <p className="font-display font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-line/70", className)} aria-hidden />;
}
