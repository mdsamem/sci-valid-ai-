"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { designLabel } from "@/lib/format";
import { MAX_COMPARE, MIN_COMPARE } from "@/lib/compare";
import type { AnalysisSummary } from "@/types/view";

/** Formulario GET (?ids=a&ids=b). El límite se aplica aquí y también en el servidor. */
export function ComparePicker({ options, selected, sample = false }: { options: AnalysisSummary[]; selected: string[]; sample?: boolean }) {
  const [chosen, setChosen] = useState<string[]>(selected);
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX_COMPARE ? [...c, id] : c));
  const atMax = chosen.length >= MAX_COMPARE;

  return (
    <Card>
      <form method="get" action="/compare" className="p-4">
        {sample && <input type="hidden" name="sample" value="1" />}
        <fieldset>
          <legend className="mb-3 text-sm font-medium text-ink">
            Select {MIN_COMPARE}–{MAX_COMPARE} completed analyses <span className="font-normal text-ink-muted">({chosen.length} selected)</span>
          </legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {options.map((a) => {
              const checked = chosen.includes(a.id);
              return (
                <li key={a.id}>
                  <label className={`flex h-full cursor-pointer items-start gap-3 rounded-xl border p-3 ${checked ? "border-brand-500 bg-brand-50" : "border-line hover:bg-canvas"} ${!checked && atMax ? "cursor-not-allowed opacity-50" : ""}`}>
                    <input type="checkbox" name="ids" value={a.id} checked={checked} disabled={!checked && atMax} onChange={() => toggle(a.id)} className="mt-0.5 size-4 accent-brand-700" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-sm font-medium text-ink">{a.title ?? "Untitled paper"}</span>
                      <span className="text-xs text-ink-muted">{designLabel(a.studyDesign)} · score {a.overallScore ?? "—"}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
        <div className="mt-4 flex items-center justify-end gap-3">
          {chosen.length < MIN_COMPARE && <p className="text-sm text-ink-muted">Select at least {MIN_COMPARE}.</p>}
          <button type="submit" disabled={chosen.length < MIN_COMPARE} className="h-10 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-50">
            Compare
          </button>
        </div>
      </form>
    </Card>
  );
}
