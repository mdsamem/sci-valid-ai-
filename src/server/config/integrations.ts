import "server-only";
import { getEnv } from "@/server/config/env";

// Estado de integraciones para la UI. Devuelve SOLO booleanos y nombres:
// nunca el valor de una clave.

export interface IntegrationStatus {
  key: string;
  label: string;
  connected: boolean;
  detail: string;
}

export function getIntegrationStatus(): IntegrationStatus[] {
  // getEnv aplica los valores automáticos de Netlify (proveedor, almacenamiento…).
  const env = getEnv() as unknown as Record<string, string | undefined>;
  const provider = env.LLM_PROVIDER ?? "mock";
  const hasKey = (provider === "anthropic" && !!env.ANTHROPIC_API_KEY) || (provider === "openai" && !!env.OPENAI_API_KEY);
  const llm = provider !== "mock" && hasKey;
  const defaultModel = provider === "anthropic" ? "claude-sonnet-5-5 (default)" : "gpt-6.2-sol (default)";
  return [
    {
      key: "llm",
      label: "AI model",
      connected: llm,
      detail: llm
        ? `Provider: ${provider} · model: ${env.LLM_MODEL || defaultModel}`
        : "Not connected — papers are read and classified, but not appraised. Nothing is simulated.",
    },
    { key: "storage", label: "PDF storage", connected: env.STORAGE_DRIVER !== "local", detail: env.STORAGE_DRIVER === "blobs" ? "Netlify Blobs (private)" : env.STORAGE_DRIVER === "s3" ? "Cloud bucket (private)" : "Local development storage" },
    ...literature(env),
  ];
}

function literature(env: Record<string, string | undefined>): IntegrationStatus[] {
  const on = env.LITERATURE_ENABLED !== "false";
  const contact = env.CONTACT_EMAIL ? "contact email set" : "add CONTACT_EMAIL for the polite pool";
  const off = "Disabled (LITERATURE_ENABLED=false)";
  return [
    { key: "crossref", label: "Crossref", connected: on, detail: on ? `DOI metadata · ${contact}` : off },
    { key: "pubmed", label: "PubMed (NCBI E-utilities)", connected: on, detail: on ? `Related reviews and PMID lookup · ${env.NCBI_API_KEY ? "API key set (10 req/s)" : "no API key (3 req/s)"}` : off },
    { key: "europepmc", label: "Europe PMC", connected: on, detail: on ? "Related articles with abstracts and open-access links" : off },
    { key: "ctgov", label: "ClinicalTrials.gov", connected: on, detail: on ? "Trial registrations cited in the paper (NCT numbers)" : off },
  ];
}
