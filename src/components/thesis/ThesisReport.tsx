// Reporte de evaluación de un tema de tesis (Server Component, en español).
import type { ReactNode } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, ExternalLink, Lightbulb, XCircle } from "lucide-react";
import { ScoreGauge } from "@/components/report/ScoreGauge";
import { Badge, Card, ProgressBar, StatusPill } from "@/components/ui";
import { Alert } from "@/components/ui/form";
import { scoreTone, type Tone } from "@/lib/format";
import { FINER, VERDICT_LABEL, type ThesisRecord, type ThesisResult, type ThesisVerdict, type Traffic } from "@/types/thesis";

const VERDICT_TONE: Record<ThesisVerdict, Tone> = { RECOMENDADO: "ok", RECOMENDADO_CON_AJUSTES: "warn", REPLANTEAR: "warn", NO_RECOMENDADO: "risk" };
const TRAFFIC: Record<Traffic, { tone: Tone; label: string }> = {
  VERDE: { tone: "ok", label: "Adecuado" },
  AMARILLO: { tone: "warn", label: "Incierto" },
  ROJO: { tone: "risk", label: "Problema" },
  SIN_DATOS: { tone: "na", label: "Sin datos" },
};

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold text-ink">
        {icon}
        {title}
      </h2>
      {children}
    </Card>
  );
}

const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString("es-MX"));

export function ThesisReport({ thesis, result }: { thesis: ThesisRecord; result: ThesisResult }) {
  const { scoring, literature: lit } = result;
  const refById = new Map(lit.references.map((r) => [r.ref, r]));
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="grid items-center gap-6 md:grid-cols-[240px_1fr]">
          <ScoreGauge score={scoring.overall} label="Puntuación global del tema" emptyText="Datos insuficientes" />
          <div className="space-y-3">
            {scoring.verdict ? (
              <StatusPill tone={VERDICT_TONE[scoring.verdict]} label={VERDICT_LABEL[scoring.verdict]} />
            ) : (
              <Badge tone="na">Sin veredicto</Badge>
            )}
            <p className="text-sm text-ink">{scoring.verdictReason}</p>
            <p className="text-sm text-ink-muted">{result.summary}</p>
          </div>
        </div>
      </Card>

      {result.redFlags.length > 0 && (
        <Alert tone="risk" title="Alertas importantes">
          <ul className="list-disc space-y-1 pl-5">
            {result.redFlags.map((f, i) => (
              <li key={i}>
                <strong>{f.severity === "ALTA" ? "Alta" : "Media"} · {f.category.charAt(0) + f.category.slice(1).toLowerCase()}:</strong> {f.issue}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <Section title="Pregunta en formato PICO">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {[
            ["P · Población", result.pico.population],
            ["I · Intervención / exposición", result.pico.intervention],
            ["C · Comparación", result.pico.comparison],
            ["O · Desenlace", result.pico.outcome],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-canvas p-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{k}</dt>
              <dd className="mt-1 text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm"><span className="font-medium text-ink">Pregunta sugerida: </span>{result.pico.reformulatedQuestion}</p>
      </Section>

      <Section title="Criterios FINER">
        <ul className="space-y-4">
          {FINER.map((f) => {
            const x = result.finer.find((y) => y.key === f.key);
            return (
              <li key={f.key}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium text-ink">{f.label} <span className="font-normal text-ink-muted">(peso {Math.round(f.weight * 100)}%)</span></span>
                  <span className="font-semibold text-ink">{x?.score ?? "—"}</span>
                </div>
                <ProgressBar value={x?.score ?? null} tone={scoreTone(x?.score ?? null)} label={`Criterio ${f.label}`} />
                <p className="mt-1.5 text-sm text-ink-muted">{x?.rationale}</p>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Novedad y literatura existente" icon={<BookOpen className="size-5 text-brand-600" aria-hidden />}>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            ["Artículos en PubMed", lit.total],
            ["Últimos 5 años", lit.lastFiveYears],
            ["Revisiones sistemáticas", lit.systematicReviews],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-lg bg-canvas p-3 text-center">
              <div className="font-display text-2xl font-semibold text-ink">{fmt(v as number | null)}</div>
              <div className="text-xs text-ink-muted">{k}</div>
            </div>
          ))}
        </div>
        <p className="text-sm text-ink">{result.novelty.statement}</p>
        {result.novelty.relatedRefs.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {result.novelty.relatedRefs.map((r) => (
              <li key={r.ref}><span className="font-medium">[{r.ref}]</span> {r.note}</li>
            ))}
          </ul>
        )}
        {lit.references.length > 0 && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-medium text-brand-700">Referencias encontradas ({lit.references.length})</summary>
            <ol className="mt-2 space-y-2">
              {lit.references.map((r) => (
                <li key={r.ref} className="text-ink-muted">
                  <span className="font-medium text-ink">[{r.ref}]</span> {r.citation}{" "}
                  {r.isReview && <Badge tone="brand">Revisión sistemática</Badge>}{" "}
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 underline">
                    {r.pmid ? `PMID ${r.pmid}` : "Ver"} <ExternalLink className="size-3" aria-hidden />
                  </a>
                </li>
              ))}
            </ol>
          </details>
        )}
        <p className="mt-3 text-xs text-ink-muted">
          Búsqueda en PubMed: <code className="break-all">{lit.query || "—"}</code>. Recuentos y referencias recuperados en tiempo real; la IA no aporta referencias.
          {lit.errors.length > 0 && ` Fuentes que fallaron: ${lit.errors.join(", ")}.`}
        </p>
        {refById.size === 0 && <p className="mt-2 text-xs text-ink-muted">No se recuperaron referencias para esta búsqueda.</p>}
      </Section>

      <Section title="Factibilidad en la residencia">
        <ul className="space-y-3">
          {result.feasibility.map((f, i) => (
            <li key={i} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
              <div className="shrink-0 sm:w-56"><StatusPill tone={TRAFFIC[f.status].tone} label={`${f.aspect}: ${TRAFFIC[f.status].label}`} /></div>
              <p className="text-sm text-ink-muted">{f.comment}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Metodología sugerida">
        <p className="text-sm"><span className="font-medium text-ink">Diseño recomendado: </span>{result.methodology.recommendedDesign}</p>
        <p className="mt-1 text-sm text-ink-muted">{result.methodology.justification}</p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Variables clave</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">{result.methodology.variables.map((v, i) => <li key={i}>{v}</li>)}</ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Sesgos previsibles y cómo reducirlos</h3>
            <ul className="space-y-2 text-sm">
              {result.methodology.biases.map((b, i) => (
                <li key={i}><span className="font-medium text-ink">{b.bias}.</span> <span className="text-ink-muted">{b.mitigation}</span></li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-4 text-sm"><span className="font-medium text-ink">Análisis estadístico: </span><span className="text-ink-muted">{result.methodology.analysis}</span></p>
        <p className="mt-2 text-sm"><span className="font-medium text-ink">Tamaño de muestra: </span><span className="text-ink-muted">{result.methodology.sampleSizeNote}</span></p>
      </Section>

      <div className="grid gap-5 md:grid-cols-2">
        <Section title="A favor" icon={<CheckCircle2 className="size-5 text-ok" aria-hidden />}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink">{result.pros.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </Section>
        <Section title="En contra" icon={<XCircle className="size-5 text-risk" aria-hidden />}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink">{result.cons.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </Section>
      </div>

      <Section title="Sugerencias para mejorar el tema" icon={<Lightbulb className="size-5 text-warn" aria-hidden />}>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink">{result.suggestions.map((s, i) => <li key={i}>{s}</li>)}</ol>
        {result.alternativeQuestions.length > 0 && (
          <>
            <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Preguntas alternativas</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-muted">{result.alternativeQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>
          </>
        )}
      </Section>

      <p className="flex items-start gap-2 text-xs text-ink-muted">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Herramienta de apoyo. La decisión final sobre el tema corresponde al residente, su asesor y el comité de investigación.
          La puntuación se calcula con pesos fijos sobre los criterios FINER (Factible 25%, Interesante 15%, Novedoso 20%, Ético 15%, Relevante 25%).
          Evaluado con {thesis.modelProvider ?? "IA"} {thesis.modelName ? `(${thesis.modelName})` : ""} el {new Date(result.generatedAt).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })}.
        </span>
      </p>
    </div>
  );
}
