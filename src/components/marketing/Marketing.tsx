import Link from "next/link";
import {
  ArrowRight, BarChart3, BookOpenCheck, FileDown, FileUp, Gauge, Globe2, Layers, Microscope, Scale, ShieldAlert, ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Badge, ButtonLink, Card, ProgressBar } from "@/components/ui";
import { ScoreGauge } from "@/components/report/ScoreGauge";

export function MarketingNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="SCI·VALID AI — Home"><Logo /></Link>
        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          <Link href="/platform" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:inline-block">Platform</Link>
          <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink">Sign in</Link>
          <ButtonLink href="/register" size="sm">Get started</ButtonLink>
        </nav>
      </div>
    </header>
  );
}

/** Vista ilustrativa del producto. Etiquetada como ejemplo: no es un análisis real. */
function HeroPreview() {
  const rows = [
    { label: "Methodology", v: 91 },
    { label: "Statistical validity", v: 84 },
    { label: "Risk of bias", v: 79 },
  ];
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-[radial-gradient(ellipse_at_top_right,var(--color-brand-100),transparent_70%)]" aria-hidden />
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-600">SCI·VALID Report</p>
          <Badge tone="demo">Illustrative example</Badge>
        </div>
        <ScoreGauge score={88} size={200} label="Example overall score" />
        <p className="mt-2 text-center text-sm font-medium text-ok">High-quality evidence</p>
        <div className="mt-5 space-y-3">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="mb-1 flex justify-between text-xs"><span className="text-ink-muted">{r.label}</span><span className="font-medium">{r.v}</span></div>
              <ProgressBar value={r.v} tone={r.v >= 80 ? "ok" : "warn"} label={r.label} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center overflow-x-clip gap-12 px-4 pb-16 pt-12 sm:px-6 md:pt-20 lg:grid-cols-[1.15fr_1fr] lg:pb-24">
      <div>
        <Badge tone="brand" className="mb-5"><Microscope className="size-3.5" aria-hidden /> First specialty: Anatomía Patológica</Badge>
        <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-brand-900 sm:text-5xl lg:text-[56px]">
          Analyze. Validate.<br /><span className="text-brand-500">Understand the Evidence.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-muted">
          SCI·VALID AI ayuda a médicos e investigadores a evaluar críticamente artículos científicos mediante inteligencia artificial y metodologías de medicina basada en evidencia.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/analyses/new" size="lg">Analyze a Paper <ArrowRight className="size-4" aria-hidden /></ButtonLink>
          <ButtonLink href="/platform" size="lg" variant="secondary">Explore the Platform</ButtonLink>
        </div>
        <p className="mt-4 text-xs text-ink-muted">AI-assisted critical appraisal of scientific evidence.</p>
      </div>
      <HeroPreview />
    </section>
  );
}

const FLOW = [
  { icon: FileUp, t: "Upload paper" },
  { icon: Layers, t: "Analyze" },
  { icon: Gauge, t: "View score" },
  { icon: Scale, t: "Strengths & weaknesses" },
  { icon: BookOpenCheck, t: "Detailed analysis" },
  { icon: Globe2, t: "Compare with evidence" },
  { icon: FileDown, t: "Export report" },
];

export function WorkflowStrip() {
  return (
    <section aria-labelledby="flow" className="border-y border-line bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 id="flow" className="font-display text-2xl font-semibold text-ink">From PDF to appraisal in one flow</h2>
        <ol className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          {FLOW.map(({ icon: Icon, t }, i) => (
            <li key={t} className="flex flex-col gap-3">
              <span className="flex items-center gap-2">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600" aria-hidden><Icon className="size-5" /></span>
                <span className="font-mono text-xs text-ink-muted">0{i + 1}</span>
              </span>
              <span className="text-sm font-medium text-ink">{t}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: BarChart3, t: "Statistical Audit", d: "Sample size, tests, confidence intervals, effect sizes, missing data, multiplicity and overfitting — each with an assessment and an explanation." },
  { icon: ShieldAlert, t: "Bias Detector", d: "Selection, measurement, confounding, attrition, reporting and study-specific biases, shown as traffic lights." },
  { icon: Scale, t: "Claims vs Evidence", d: "What the authors conclude, set against the data they actually present." },
  { icon: Microscope, t: "Pathology Review", d: "Diagnostic criteria, IHC (clone, controls, cutoff), molecular validation and oncologic reporting items." },
  { icon: Globe2, t: "Global Relevance", d: "Novelty, clinical and international relevance, and consistency with existing literature." },
  { icon: FileDown, t: "Exportable report", d: "A structured appraisal you can save, compare and share." },
];

export function FeatureGrid() {
  return (
    <section aria-labelledby="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <h2 id="features" className="font-display text-2xl font-semibold text-ink">A structured appraisal, not a chatbot</h2>
      <p className="mt-2 max-w-2xl text-ink-muted">Each dimension is evaluated by a dedicated module and combined with a transparent, versioned scoring model.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, t, d }) => (
          <Card key={t} className="p-6">
            <Icon className="size-6 text-brand-600" aria-hidden />
            <h3 className="mt-4 font-display font-semibold text-ink">{t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{d}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}

export function TransparencySection() {
  const items = [
    { t: "Every value shows its source", d: "Extracted from the PDF, detected by rules, generated by AI or retrieved from a scientific database — always labelled." },
    { t: "Real analysis vs demo data", d: "Sample data is always marked as demo. Simulated values are never presented as scientific results." },
    { t: "Verifiable references only", d: "External statements are linked to PubMed, Europe PMC, Crossref or ClinicalTrials.gov records." },
  ];
  return (
    <section aria-labelledby="transparency" className="bg-brand-900 text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <ShieldCheck className="size-8 text-brand-200" aria-hidden />
          <h2 id="transparency" className="mt-4 font-display text-2xl font-semibold">Built for scientific honesty</h2>
          <p className="mt-2 text-brand-200">Decision support for experts. It does not replace your own critical reading.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-3">
          {items.map((i) => (
            <li key={i.t} className="rounded-xl bg-white/[0.06] p-5">
              <h3 className="font-medium">{i.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-brand-200">{i.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function MarketingFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo subtitle />
        <p>AI-assisted critical appraisal of scientific evidence. Not a substitute for expert judgement.</p>
      </div>
    </footer>
  );
}
