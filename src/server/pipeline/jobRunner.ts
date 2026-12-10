// Ejecución en segundo plano detrás de una interfaz.
// - inline:  mismo proceso (setImmediate). Válido con `next start` en un
//   servidor propio (VPS, Railway, Render).
// - netlify: la ruta de subida invoca una Netlify Background Function
//   (src/server/jobs/background.ts), que responde 202 al instante y puede
//   trabajar hasta 15 minutos. El pipeline es reanudable y la reserva
//   (systemClaim) impide dos ejecuciones simultáneas del mismo análisis.

import { signJobToken } from "@/server/jobs/token";

export interface JobRunner {
  /**
   * Encola el análisis. Se espera (await) antes de responder al usuario.
   * `origin` es la URL pública por la que entró la petición: en Netlify cada
   * deploy (producción, preview, agente) tiene la suya y su propia función.
   */
  enqueue(analysisId: string, ctx?: { origin?: string }): void | Promise<void>;
}

export function createInlineJobRunner(run: (analysisId: string) => Promise<void>, log: (msg: string, err?: unknown) => void = console.error): JobRunner {
  const running = new Set<string>();
  return {
    enqueue(analysisId) {
      if (running.has(analysisId)) return;
      running.add(analysisId);
      // Se difiere al siguiente ciclo para no retrasar la respuesta HTTP.
      setImmediate(() => {
        run(analysisId)
          .catch((err) => log(`job ${analysisId} crashed`, err))
          .finally(() => running.delete(analysisId));
      });
    },
  };
}

export function createNetlifyJobRunner(cfg: {
  /** URL fija, o construida a partir del origen de la petición. */
  functionUrl: string | ((origin?: string) => string);
  /** Secreto fijo o función que lo obtiene (p. ej. de Netlify Blobs). */
  secret: string | (() => Promise<string>);
  fetch?: typeof fetch;
  now?: () => number;
  log?: (msg: string, err?: unknown) => void;
}): JobRunner {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? Date.now;
  return {
    async enqueue(analysisId, ctx) {
      const url = typeof cfg.functionUrl === "string" ? cfg.functionUrl : cfg.functionUrl(ctx?.origin);
      const ts = Math.floor(now() / 1000);
      const secret = typeof cfg.secret === "string" ? cfg.secret : await cfg.secret();
      // Una background function responde 202 en cuanto acepta la invocación,
      // así que esperar a esta llamada no retrasa la respuesta al usuario.
      const res = await doFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-sci-job": `${ts}.${signJobToken(secret, analysisId, ts)}` },
        body: JSON.stringify({ analysisId }),
      });
      if (res.status !== 202 && !res.ok) {
        // No se lanza: el análisis queda QUEUED y el usuario puede reanudarlo.
        cfg.log?.(`background function returned ${res.status} for ${analysisId}`);
      }
    },
  };
}
