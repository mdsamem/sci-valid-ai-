// Secciones de detalle del informe: Claims, Statistical Audit, Bias, Relevance, Pathology.
import { BarChart3, BookOpen, ExternalLink, Globe2, Microscope, Scale, ShieldAlert } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, EmptyState, ProgressBar, StatusPill } from "@/components/ui";
import { CLAIM_LABEL, TRAFFIC_TONE, scoreTone, type Tone } from "@/lib/format";
import type { ReviewField, SpecialtyReview } from "@/specialties/types";
import type { TrafficLight } from "@/types/analysis";
import type { BiasItemView, ClaimView, ReferenceView, RelevanceView, StatItemView } from "@/types/view";
import { ProvenanceTag } from "./Provenance";
import { ScoreGauge } from "./ScoreGauge";

const TRAFFIC_LABEL: Record<TrafficLight, string> = {
  GREEN: "Adequate",
  AMBER: "Some concerns",
  RED: "Problem",
  NOT_ASSESSABLE: "Not assessable",
};
const BIAS_LABEL: Record<TrafficLight, string> = {
  GREEN: "Low risk",
  AMBER: "Some concerns",
  RED: "High risk",
  NOT_ASSESSABLE: "Not assessable",
};

/** Sección sin evaluar: se dice, no se rellena. */
export function NotAssessed() {
  return <EmptyState title="Not assessed" description="This section requires an AI model. It was skipped for this analysis." />;
}

// ── Claims vs Evidence ─────────────────────────────────────────
export function ClaimsTable({ claims }: { claims: ClaimView[] }) {
  return (
    <Card>
      <CardHeader icon={<Scale className="size-5" />} title="Claims vs Evidence" description="What the authors conclude, against what the data show." />
      {claims.length === 0 ? (
        <NotAssessed />
      ) : (
        <>
          {/* Tabla ≥ md */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas text-xs uppercase tracking-[0.06em] text-ink-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Authors claim</th>
                  <th scope="col" className="px-5 py-3 font-medium">Evidence found</th>
                  <th scope="col" className="px-5 py-3 font-medium">Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {claims.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="px-5 py-4 text-ink">{c.claim}</td>
                    <td className="px-5 py-4 text-ink-muted">{c.evidence ?? <em>No supporting data found</em>}</td>
                    <td className="space-y-2 px-5 py-4">
                      <StatusPill {...CLAIM_LABEL[c.assessment]} />
                      <p className="text-xs text-ink-muted">{c.rationale}</p>
                      <ProvenanceTag provenance={c.provenance} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Tarjetas < md */}
          <ul className="divide-y divide-line md:hidden">
            {claims.map((c) => (
              <li key={c.id} className="space-y-2 px-5 py-4 text-sm">
                <StatusPill {...CLAIM_LABEL[c.assessment]} />
                <p className="font-medium text-ink">{c.claim}</p>
                <p className="text-ink-muted"><span className="font-medium text-ink">Evidence: </span>{c.evidence ?? "No supporting data found"}</p>
                <p className="text-xs text-ink-muted">{c.rationale}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

// ── Statistical Audit ──────────────────────────────────────────
export function StatAuditList({ items }: { items: StatItemView[] }) {
  return (
    <Card>
      <CardHeader icon={<BarChart3 className="size-5" />} title="Statistical Audit" description="Assessment and explanation for each statistical element." />
      {items.length === 0 && <NotAssessed />}
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.key} className="grid gap-2 px-5 py-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-start sm:gap-6">
            <div>
              <p className="text-sm font-medium text-ink">{i.label}</p>
              <p className="text-xs text-ink-muted">{i.reported ?? "Not reported"}</p>
            </div>
            <p className="text-sm text-ink-muted">{i.explanation}</p>
            <div className="flex gap-2 sm:flex-col sm:items-end">
              <StatusPill tone={TRAFFIC_TONE[i.assessment]} label={TRAFFIC_LABEL[i.assessment]} />
              <ProvenanceTag provenance={i.provenance} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── Bias Detector ──────────────────────────────────────────────
const lightOrder: Tone[] = ["risk", "warn", "ok"];
const lightColor: Record<Tone, string> = { risk: "bg-risk", warn: "bg-warn", ok: "bg-ok", na: "bg-na" };

function TrafficLightIcon({ judgement }: { judgement: TrafficLight }) {
  const active = TRAFFIC_TONE[judgement];
  return (
    <span className="flex gap-1 rounded-full bg-brand-900 p-1" aria-hidden>
      {lightOrder.map((t) => (
        <span key={t} className={`size-2.5 rounded-full ${active === t ? lightColor[t] : "bg-white/15"}`} />
      ))}
    </span>
  );
}

export function BiasTrafficLights({ items }: { items: BiasItemView[] }) {
  const groups = [
    { title: "Core domains", items: items.filter((i) => !i.isStudySpecific) },
    { title: "Study-specific biases", items: items.filter((i) => i.isStudySpecific) },
  ].filter((g) => g.items.length > 0);
  return (
    <Card>
      <CardHeader icon={<ShieldAlert className="size-5" />} title="Bias Detector" description="Traffic-light judgement per bias domain." />
      {items.length === 0 && <NotAssessed />}
      <CardBody className="space-y-6">
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{g.title}</h3>
            <ul className="grid gap-3 md:grid-cols-2">
              {g.items.map((b) => (
                <li key={b.domain} className="rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-ink">{b.label}</p>
                    <TrafficLightIcon judgement={b.judgement} />
                  </div>
                  <div className="mt-2"><StatusPill tone={TRAFFIC_TONE[b.judgement]} label={BIAS_LABEL[b.judgement]} /></div>
                  <p className="mt-2 text-sm text-ink-muted">{b.explanation}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

// ── Global Relevance ───────────────────────────────────────────
export function RelevancePanel({ relevance }: { relevance: RelevanceView | null }) {
  return (
    <Card>
      <CardHeader icon={<Globe2 className="size-5" />} title="Global Relevance" />
      {!relevance ? (
        <EmptyState title="Relevance not assessed" description="This section requires an AI model. Related literature, if found, is listed below." />
      ) : (
        <CardBody className="grid gap-8 md:grid-cols-[16rem_1fr] md:items-center">
          <div className="text-center">
            <ScoreGauge score={relevance.globalImpactScore} size={200} label="Global Impact Score" />
            <p className="mt-2 text-sm font-medium text-ink">Global Impact Score</p>
          </div>
          <div className="space-y-4">
            {relevance.dimensions.map((d) => (
              <div key={d.key}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="text-ink">{d.label}</span>
                  <span className="font-medium text-ink">{d.score ?? <span className="text-na">Not assessable</span>}</span>
                </div>
                <ProgressBar value={d.score} tone={scoreTone(d.score)} label={d.label} />
              </div>
            ))}
            {relevance.narrative && <p className="text-sm text-ink-muted">{relevance.narrative}</p>}
            <ProvenanceTag provenance={relevance.provenance} />
          </div>
        </CardBody>
      )}
    </Card>
  );
}

// ── Evidencia relacionada (registros reales de PubMed / Europe PMC / ClinicalTrials.gov) ──
const SOURCE_LABEL: Record<string, string> = { PUBMED: "PubMed", EUROPE_PMC: "Europe PMC", CROSSREF: "Crossref", CLINICALTRIALS_GOV: "ClinicalTrials.gov" };
const RELATION: Record<NonNullable<ReferenceView["relation"]>, { label: string; tone: Tone }> = {
  SUPPORTS: { label: "Supports", tone: "ok" },
  CONTRADICTS: { label: "Contradicts", tone: "risk" },
  RELATED: { label: "Related", tone: "na" },
  REGISTRATION: { label: "Trial registration", tone: "na" },
};

export function RelatedEvidenceList({ references }: { references: ReferenceView[] }) {
  return (
    <Card>
      <CardHeader icon={<BookOpen className="size-5" />} title="Related evidence" description="Records retrieved from scientific databases. Each one links to its source." />
      {references.length === 0 ? (
        <EmptyState title="No related records" description="No literature was retrieved for this paper." />
      ) : (
        <ul className="divide-y divide-line">
          {references.map((r) => (
            <li key={r.id} className="space-y-1.5 px-5 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                {r.relation && <StatusPill {...RELATION[r.relation]} />}
                <Badge>{SOURCE_LABEL[r.source] ?? r.source}</Badge>
                {r.pmid && <Badge className="font-mono">PMID {r.pmid}</Badge>}
              </div>
              <p className="text-ink">{r.citation}</p>
              {r.note && <p className="text-ink-muted">{r.note}</p>}
              {r.url && (
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                  {r.doi ? `doi.org/${r.doi}` : "View record"} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ── Pathology Review (genérico para cualquier especialidad) ─────
const FIELD_STATUS: Record<ReviewField["assessment"], { label: string; tone: Tone }> = {
  ADEQUATE: { label: "Reported", tone: "ok" },
  PARTIAL: { label: "Partial", tone: "warn" },
  NOT_REPORTED: { label: "Not reported", tone: "risk" },
  NOT_APPLICABLE: { label: "N/A", tone: "na" },
};

export function SpecialtyReviewPanel({ review }: { review: SpecialtyReview }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand"><Microscope className="size-3.5" aria-hidden /> Pathology Review</Badge>
        <ProvenanceTag provenance={review.provenance} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {review.sections.map((s) => (
          <Card key={s.key}>
            <CardHeader title={s.title} />
            <ul className="divide-y divide-line">
              {s.fields.map((f) => (
                <li key={f.key} className="flex items-start justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{f.label}</p>
                    {f.reported && <p className="text-xs text-ink-muted">{f.reported}</p>}
                  </div>
                  <StatusPill {...FIELD_STATUS[f.assessment]} />
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
