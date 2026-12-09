import { Card, CardBody, StatusPill } from "@/components/ui";
import { FindingsPanel } from "@/components/report/FindingsPanel";
import { ExtractionCard, StudyDesignCard } from "@/components/report/PaperInfo";
import { ScoreGauge } from "@/components/report/ScoreGauge";
import { SubscoreGrid } from "@/components/report/Scores";
import { TrustCard } from "@/components/report/TrustCard";
import { scoreTone } from "@/lib/format";
import { requireAnalysis } from "./data";

export default async function ReportOverview({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAnalysis(params);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <Card>
          <CardBody className="flex h-full flex-col items-center justify-center gap-3 py-6 text-center">
            <h2 className="text-sm font-medium uppercase tracking-[0.08em] text-ink-muted">Overall Score</h2>
            <ScoreGauge score={a.overallScore} />
            <div>
              <p className="text-xs uppercase tracking-[0.08em] text-ink-muted">Evidence Level</p>
              <div className="mt-1.5">
                <StatusPill tone={scoreTone(a.overallScore)} label={a.evidenceLevel ?? "Not enough data"} />
              </div>
            </div>
            <p className="max-w-[16rem] text-xs text-ink-muted">Internal SCI·VALID scale. Not a formal GRADE rating.</p>
          </CardBody>
        </Card>
        <TrustCard trust={a.trust} />
      </div>
      {(a.classification || a.extraction) && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {a.classification && <StudyDesignCard c={a.classification} />}
          {a.extraction && <ExtractionCard x={a.extraction} paper={a.paper} />}
        </div>
      )}
      <section aria-labelledby="subscores">
        <h2 id="subscores" className="mb-3 font-display text-base font-semibold text-ink">Subscores</h2>
        <SubscoreGrid scores={a.scores} />
      </section>
      <FindingsPanel findings={a.findings} />
    </div>
  );
}
