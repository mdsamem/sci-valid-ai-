"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import { buttonClass } from "@/components/ui";

/** Descarga directa (GET con la cookie de sesión). Desactivado mientras el análisis no termina. */
export function ExportMenu({ id, ready }: { id: string; ready: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const href = (f: "pdf" | "docx") => `/api/analyses/${encodeURIComponent(id)}/export?format=${f}`;
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        className={buttonClass("secondary")}
        disabled={!ready}
        title={ready ? undefined : "Available when the analysis has finished"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Download className="size-4" aria-hidden /> Export Report
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          {(["pdf", "docx"] as const).map((f) => (
            <a key={f} role="menuitem" href={href(f)} download onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-3 text-sm text-ink hover:bg-canvas">
              <FileText className="size-4 text-brand-600" aria-hidden /> {f === "pdf" ? "PDF document" : "Word document (.docx)"}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
