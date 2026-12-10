import type { Metadata } from "next";
import { SourceTabs } from "@/components/analysis/SourceTabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { getDeps } from "@/server/container";

export const metadata: Metadata = { title: "New analysis" };

export default function NewAnalysisPage() {
  const { llmConnected, llmInfo, env } = getDeps();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="New analysis" title="Analyze a Scientific Paper" description="Upload the full-text PDF for the most complete appraisal." />
      <SourceTabs maxSizeMb={env.MAX_PDF_SIZE_MB} uploadMode={env.UPLOAD_MODE} />
      <div className="mt-4 space-y-1 text-xs text-ink-muted">
        <p>Do not upload documents containing identifiable patient information. Published articles only.</p>
        {llmConnected ? (
          <p>The article text is sent to {llmInfo?.provider === "anthropic" ? "Anthropic (Claude)" : "OpenAI"} ({llmInfo?.model}) for the AI appraisal; the provider’s API data policies apply.</p>
        ) : (
          <p>No AI model is connected: the paper will be read and classified, but methodology, statistics, bias and conclusions will not be assessed.</p>
        )}
      </div>
    </div>
  );
}
