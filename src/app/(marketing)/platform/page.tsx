import type { Metadata } from "next";
import { FeatureGrid, TransparencySection } from "@/components/marketing/Marketing";
import { Card } from "@/components/ui";

export const metadata: Metadata = { title: "Platform" };

const FRAMEWORKS = [
  { design: "Randomized trials", refs: "CONSORT · RoB 2" },
  { design: "Observational studies", refs: "STROBE · ROBINS-I" },
  { design: "Diagnostic accuracy", refs: "STARD · QUADAS-2" },
  { design: "Prognostic models", refs: "TRIPOD · PROBAST" },
  { design: "Tumour marker prognostic studies", refs: "REMARK" },
  { design: "Systematic reviews", refs: "PRISMA · AMSTAR 2" },
];

export default function PlatformPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-600">The platform</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-brand-900 sm:text-4xl">Critical appraisal, structured by study design</h1>
        <p className="mt-3 max-w-2xl text-ink-muted">
          SCI·VALID AI identifies the study design first and applies the reporting and risk-of-bias frameworks that fit it.
        </p>
        <Card className="mt-8 overflow-hidden">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Appraisal frameworks by study design</caption>
            <thead className="bg-canvas text-xs uppercase tracking-[0.06em] text-ink-muted">
              <tr><th scope="col" className="px-5 py-3 font-medium">Study design</th><th scope="col" className="px-5 py-3 font-medium">Reference frameworks</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {FRAMEWORKS.map((f) => (
                <tr key={f.design}><td className="px-5 py-3 text-ink">{f.design}</td><td className="px-5 py-3 font-mono text-xs text-ink-muted">{f.refs}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>
      <FeatureGrid />
      <TransparencySection />
    </>
  );
}
