"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { FileText, FileUp, Lock, X } from "lucide-react";
import { Button, ProgressBar } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import { ApiError, uploadPaper, uploadPaperChunked, uploadPaperDirect, type UploadMode } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { checkPdfMeta, checkPdfSignature, formatBytes } from "@/lib/validation/upload";

type State =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "ready"; file: File }
  | { kind: "uploading"; file: File; pct: number }
  | { kind: "error"; message: string; file?: File; notImplemented?: boolean };

export function PdfDropzone({ maxSizeMb, uploadMode = "multipart" }: { maxSizeMb: number; uploadMode?: UploadMode }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);

  async function accept(file: File | undefined) {
    if (!file) return;
    const meta = checkPdfMeta(file, maxSizeMb);
    if (!meta.ok) return setState({ kind: "error", message: meta.message });
    setState({ kind: "checking" });
    const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    const sig = checkPdfSignature(head);
    setState(sig.ok ? { kind: "ready", file } : { kind: "error", message: sig.message });
  }

  async function upload(file: File) {
    abort.current = new AbortController();
    setState({ kind: "uploading", file, pct: 0 });
    try {
      const send = uploadMode === "direct" ? uploadPaperDirect : uploadMode === "chunked" ? uploadPaperChunked : uploadPaper;
      const res = await send(file, (pct) => setState({ kind: "uploading", file, pct }), abort.current.signal);
      router.push(`/analyses/${res.analysisId}/processing`);
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError("Unexpected error during upload.", 0);
      if (err.status === 401) return router.push("/login?next=%2Fanalyses%2Fnew");
      setState({ kind: "error", file, message: err.message, notImplemented: err.code === "not_implemented" });
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void accept(e.dataTransfer.files[0]);
  }

  const reset = () => {
    abort.current?.abort();
    setState({ kind: "idle" });
    if (input.current) input.current.value = "";
  };

  const file = "file" in state ? state.file : undefined;

  return (
    <div className="space-y-4">
      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "rounded-xl border-2 border-dashed transition-colors",
            dragging ? "border-brand-500 bg-brand-50" : "border-brand-200 bg-brand-50/50 hover:border-brand-500 hover:bg-brand-50",
          )}
        >
          <label className="flex cursor-pointer flex-col items-center px-6 py-14 text-center focus-within:outline-2 focus-within:outline-brand-500">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm" aria-hidden>
              <FileUp className="size-7" />
            </span>
            <span className="mt-4 font-display text-lg font-semibold text-ink">
              {state.kind === "checking" ? "Checking file…" : "Drag and drop your paper here"}
            </span>
            <span className="mt-1 text-sm text-ink-muted">
              or <span className="font-medium text-brand-600 underline">browse files</span> · PDF only · up to {maxSizeMb} MB
            </span>
            <input
              ref={input}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              data-testid="pdf-input"
              onChange={(e) => void accept(e.target.files?.[0])}
            />
            <span className="mt-6 flex items-center gap-1.5 text-xs text-ink-muted">
              <Lock className="size-3.5" aria-hidden /> Stored privately. Only you can access your papers.
            </span>
          </label>
        </div>
      ) : (
        <div className="rounded-xl border border-line p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-risk-soft text-risk" aria-hidden>
              <FileText className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink" data-testid="file-name">{file.name}</p>
              <p className="text-xs text-ink-muted">{formatBytes(file.size)} · PDF</p>
            </div>
            <button type="button" onClick={reset} className="rounded-lg p-2 text-ink-muted hover:bg-canvas hover:text-ink" aria-label="Remove file">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {state.kind === "uploading" && (
            <div className="mt-4 space-y-1.5">
              <ProgressBar value={state.pct} tone="ok" label="Upload progress" />
              <p className="text-xs text-ink-muted" aria-live="polite">{state.pct >= 95 ? "Checking the file…" : `Uploading… ${state.pct}%`}</p>
            </div>
          )}
        </div>
      )}

      {state.kind === "error" && (
        <Alert tone={state.notImplemented ? "warn" : "risk"} title={state.notImplemented ? "Analysis backend not connected yet" : "We couldn't use this file"}>
          <p>{state.message}</p>
          {state.notImplemented && (
            <p className="mt-1">
              You can still walk through the interface with sample data:{" "}
              <Link href="/analyses/demo/processing" className="font-medium underline">open the demo run</Link>.
            </p>
          )}
        </Alert>
      )}

      {file && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => upload(file)} disabled={state.kind === "uploading"} size="lg">
            {state.kind === "uploading" ? "Uploading…" : state.kind === "error" ? "Try again" : "Analyze paper"}
          </Button>
          <Button variant="secondary" size="lg" onClick={reset}>
            {state.kind === "uploading" ? "Cancel" : "Choose another file"}
          </Button>
        </div>
      )}
    </div>
  );
}
