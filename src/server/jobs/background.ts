// Lógica de la Netlify Background Function, independiente de Netlify para
// poder probarla. El archivo netlify/functions-src/run-analysis-background.ts
// solo la conecta con las dependencias de producción.
//
// Semántica de Netlify: la invocación ya respondió 202 al llamante. Si esta
// función lanza un error, Netlify la reintenta (1 y 2 minutos después). Por
// eso solo se lanza ante fallos de infraestructura (base de datos caída);
// los fallos de un paso del pipeline los registra runAnalysis como FAILED.

import { verifyJobToken } from "./token";

/** Netlify corta a los 15 min. La reserva dura algo más para no solaparse con un reintento. */
export const JOB_LEASE_MS = 16 * 60 * 1000;

export interface BackgroundDeps {
  secret: string | (() => Promise<string>);
  claim(id: string, until: Date, now: Date): Promise<boolean>;
  release(id: string): Promise<void>;
  run(id: string): Promise<void>;
  now?: () => Date;
  log?: (msg: string, err?: unknown) => void;
}

const ID = /^(thesis:|draft:)?[A-Za-z0-9_-]{8,64}$/;

export function createBackgroundHandler(getDeps: () => BackgroundDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const d = getDeps();
    const now = d.now ?? (() => new Date());
    const body = (await req.json().catch(() => null)) as { analysisId?: unknown } | null;
    const id = typeof body?.analysisId === "string" ? body.analysisId : "";
    if (!ID.test(id)) return new Response(null, { status: 400 });
    const secret = typeof d.secret === "string" ? d.secret : await d.secret();
    if (!verifyJobToken(secret, id, req.headers.get("x-sci-job"), Math.floor(now().getTime() / 1000))) {
      d.log?.(`rejected job invocation for ${id}: bad token`);
      return new Response(null, { status: 401 });
    }
    if (!(await d.claim(id, new Date(now().getTime() + JOB_LEASE_MS), now()))) {
      d.log?.(`job ${id} skipped: already running or finished`);
      return new Response(null, { status: 409 });
    }
    try {
      await d.run(id);
    } finally {
      await d.release(id).catch((e) => d.log?.(`release ${id} failed`, e));
    }
    return new Response(null, { status: 204 });
  };
}
