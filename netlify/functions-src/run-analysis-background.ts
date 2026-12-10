// Netlify Background Function. El sufijo "-background" del nombre del
// archivo es lo que le indica a Netlify que responda 202 al instante y deje
// trabajar a la función hasta 15 minutos.
//
// No se despliega este archivo directamente: `npm run build:functions` lo
// empaqueta con esbuild (condición react-server, rutas "@/…") en
// netlify/functions/run-analysis-background.mjs.

import { getDeps } from "@/server/container";
import { createBackgroundHandler } from "@/server/jobs/background";
import { THESIS_JOB_PREFIX } from "@/server/thesis/run";
import { DRAFT_JOB_PREFIX } from "@/server/thesis/draft";

export default createBackgroundHandler(() => {
  const d = getDeps();
  if (!d.runPipeline || !d.jobSecret) throw new Error("Background jobs are not configured");
  return {
    secret: d.jobSecret,
    // "thesis:<id>" → evaluación de tema de tesis; si no, análisis de artículo.
    claim: (id, until, now) =>
      id.startsWith(THESIS_JOB_PREFIX)
        ? d.repos.theses.systemClaim(id.slice(THESIS_JOB_PREFIX.length), until, now)
        : id.startsWith(DRAFT_JOB_PREFIX)
          ? d.repos.thesisDrafts.systemClaim(id.slice(DRAFT_JOB_PREFIX.length), until, now)
          : d.repos.analyses.systemClaim(id, until, now),
    release: (id) =>
      id.startsWith(THESIS_JOB_PREFIX)
        ? d.repos.theses.systemRelease(id.slice(THESIS_JOB_PREFIX.length))
        : id.startsWith(DRAFT_JOB_PREFIX)
          ? d.repos.thesisDrafts.systemRelease(id.slice(DRAFT_JOB_PREFIX.length))
          : d.repos.analyses.systemRelease(id),
    run: d.runPipeline,
    log: d.log,
  };
});
