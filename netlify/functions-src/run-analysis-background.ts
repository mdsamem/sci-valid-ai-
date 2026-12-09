// Netlify Background Function. El sufijo "-background" del nombre del
// archivo es lo que le indica a Netlify que responda 202 al instante y deje
// trabajar a la función hasta 15 minutos.
//
// No se despliega este archivo directamente: `npm run build:functions` lo
// empaqueta con esbuild (condición react-server, rutas "@/…") en
// netlify/functions/run-analysis-background.mjs.

import { getDeps } from "@/server/container";
import { createBackgroundHandler } from "@/server/jobs/background";

export default createBackgroundHandler(() => {
  const d = getDeps();
  if (!d.env.JOB_SECRET || !d.runPipeline) throw new Error("JOB_SECRET is not configured");
  return {
    secret: d.env.JOB_SECRET,
    claim: (id, until, now) => d.repos.analyses.systemClaim(id, until, now),
    release: (id) => d.repos.analyses.systemRelease(id),
    run: d.runPipeline,
    log: d.log,
  };
});
