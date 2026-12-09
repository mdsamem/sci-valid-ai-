import { cn } from "@/lib/cn";

/** Marca propia: lente con trazo de validación. Sin logos de terceros. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-brand-700" />
      <circle cx="14" cy="14" r="7.5" fill="none" stroke="white" strokeWidth="2" />
      <path d="M10.5 14.2l2.4 2.4 4.6-4.8" fill="none" stroke="#7fb3ea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.6 19.6l5 5" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ subtitle = false, className }: { subtitle?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-bold tracking-tight text-brand-900">
          SCI<span className="text-brand-500">·</span>VALID <span className="font-medium text-brand-600">AI</span>
        </span>
        {subtitle && <span className="block text-[11px] uppercase tracking-[0.08em] text-ink-muted">Scientific Evidence Validation</span>}
      </span>
    </span>
  );
}
