"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button, ButtonLink, Card, EmptyState } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Fase 10: enviar a monitorización (Sentry u otro). Nunca se muestra el stack al usuario.
    console.error(error);
  }, [error]);
  return (
    <Card>
      <EmptyState
        icon={<AlertTriangle className="size-5" />}
        title="Something went wrong"
        description={`This page could not be loaded. ${error.digest ? `Reference: ${error.digest}` : ""}`}
        action={
          <div className="flex gap-2">
            <Button onClick={reset}>Try again</Button>
            <ButtonLink href="/dashboard" variant="secondary">Dashboard</ButtonLink>
          </div>
        }
      />
    </Card>
  );
}
