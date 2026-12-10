"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FilePlus2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui";
import { createProject } from "./api";

/** Crea una tesis (vacía o a partir de un tema evaluado) y abre el espacio de redacción. */
export function NewThesisButton({ evaluationId, label = "Nueva tesis", variant = "primary" }: { evaluationId?: string; label?: string; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const { id } = await createProject(evaluationId);
            router.push(`/thesis/write/${id}`);
          } catch (e) {
            setError(e instanceof Error ? e.message : "No se pudo crear la tesis.");
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FilePlus2 className="size-4" aria-hidden />}
        {label}
      </Button>
      {error && <span className="text-xs text-risk">{error}</span>}
    </span>
  );
}
