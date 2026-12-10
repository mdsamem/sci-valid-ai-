// Llamadas del redactor de tesis (navegador). Errores con el mensaje del servidor.
import type { ThesisProjectData } from "@/lib/thesis-writer";

export class WriterError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  } catch {
    throw new WriterError("Sin conexión con el servidor.", 0);
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new WriterError(body?.error ?? `Error del servidor (${res.status}).`, res.status);
  return body as T;
}

export const createProject = (evaluationId?: string) =>
  req<{ id: string }>("/api/thesis-projects", { method: "POST", body: JSON.stringify(evaluationId ? { evaluationId } : {}) });
export const saveProject = (id: string, data: ThesisProjectData, version: number) =>
  req<{ version: number }>(`/api/thesis-projects/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ data, version }) });
export const deleteProject = (id: string) => req<{ ok: true }>(`/api/thesis-projects/${encodeURIComponent(id)}`, { method: "DELETE" });
export const requestDraft = (id: string, body: { sectionId: string; length: string; tone: string; points: string }) =>
  req<{ id: string }>(`/api/thesis-projects/${encodeURIComponent(id)}/drafts`, { method: "POST", body: JSON.stringify(body) });
export type DraftState = { id: string; status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED"; text: string | null; notes: string[] | null; errorMessage: string | null };
export const getDraft = (draftId: string) => req<DraftState>(`/api/thesis-drafts/${encodeURIComponent(draftId)}`, { cache: "no-store" });
