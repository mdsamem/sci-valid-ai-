"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getAnalysisStatus } from "@/lib/api/client";
import { ANALYSIS_STEPS } from "@/types/analysis";
import type { AnalysisStatusResponse } from "@/types/api";

const POLL_MS = 2000;
const MAX_BACKOFF_MS = 10000;
const DEMO_STEP_MS = 900;

const isTerminal = (s: AnalysisStatusResponse["status"]) => s === "COMPLETED" || s === "FAILED" || s === "CANCELLED";

/** Ejecución DEMO: avanza los pasos con un temporizador. No analiza nada y se rotula como demo. */
function demoSnapshot(id: string, done: number): AnalysisStatusResponse {
  const total = ANALYSIS_STEPS.length;
  return {
    id,
    mode: "DEMO",
    status: done >= total ? "COMPLETED" : "PROCESSING",
    steps: ANALYSIS_STEPS.map((s, i) => ({
      key: s.key,
      status: i < done ? "DONE" : i === done ? "RUNNING" : "PENDING",
      message: i < done ? "Demo step — no analysis performed" : null,
    })),
  };
}

export function useAnalysisStatus(id: string, demo: boolean) {
  const [data, setData] = useState<AnalysisStatusResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const failures = useRef(0);

  useEffect(() => {
    if (demo) {
      let done = 0;
      setData(demoSnapshot(id, 0));
      const t = setInterval(() => {
        done += 1;
        setData(demoSnapshot(id, done));
        if (done >= ANALYSIS_STEPS.length) clearInterval(t);
      }, DEMO_STEP_MS);
      return () => clearInterval(t);
    }

    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const res = await getAnalysisStatus(id, ctrl.signal);
        failures.current = 0;
        setError(null);
        setData(res);
        if (!isTerminal(res.status)) timer = setTimeout(tick, POLL_MS);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        const err = e instanceof ApiError ? e : new ApiError("Unexpected error.", 0);
        setError(err);
        // Errores definitivos: no reintentar solo.
        if (err.status === 401 || err.status === 404 || err.code === "not_implemented") return;
        failures.current += 1;
        timer = setTimeout(tick, Math.min(POLL_MS * 2 ** failures.current, MAX_BACKOFF_MS));
      }
    };
    void tick();
    return () => {
      ctrl.abort();
      if (timer) clearTimeout(timer);
    };
  }, [id, demo, attempt]);

  const retry = useCallback(() => {
    failures.current = 0;
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  return { data, error, retry };
}
