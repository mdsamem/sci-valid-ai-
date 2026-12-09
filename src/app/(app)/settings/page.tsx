import type { Metadata } from "next";
import { PlugZap, UserRound } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardBody, CardHeader, StatusPill } from "@/components/ui";
import { Alert, Field, inputClass } from "@/components/ui/form";
import { getIntegrationStatus } from "@/server/config/integrations";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  const integrations = getIntegrationStatus();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Your profile and the status of the platform's integrations." />
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<UserRound className="size-5" />} title="Profile" />
          <CardBody className="space-y-4">
            <Alert tone="info">Profile editing is enabled together with accounts in Phase 4.</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="s-name" label="Full name"><input id="s-name" disabled className={inputClass} placeholder="—" /></Field>
              <Field id="s-email" label="Email"><input id="s-email" disabled className={inputClass} placeholder="—" /></Field>
              <Field id="s-inst" label="Institution"><input id="s-inst" disabled className={inputClass} placeholder="—" /></Field>
              <Field id="s-spec" label="Default specialty"><input id="s-spec" disabled className={inputClass} defaultValue="Anatomía Patológica" /></Field>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader icon={<PlugZap className="size-5" />} title="Integrations" description="What is connected determines whether an analysis is REAL or DEMO." />
          <ul className="divide-y divide-line">
            {integrations.map((i) => (
              <li key={i.key} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-ink">{i.label}</p>
                  <p className="text-xs text-ink-muted">{i.detail}</p>
                </div>
                <StatusPill tone={i.connected ? "ok" : "na"} label={i.connected ? "Connected" : "Not connected"} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
