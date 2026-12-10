import { cn } from "@/lib/cn";
import { scoreTone, type Tone } from "@/lib/format";

const stroke: Record<Tone, string> = { ok: "stroke-ok", warn: "stroke-warn", risk: "stroke-risk", na: "stroke-na" };

/** Gauge semicircular. SVG puro (sin JS); `null` muestra "Not enough data". */
export function ScoreGauge({ score, size = 220, label = "Overall score", emptyText = "Not enough data" }: { score: number | null; size?: number; label?: string; emptyText?: string }) {
  const tone = scoreTone(score);
  const arc = "M 20 100 A 80 80 0 0 1 180 100";
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={score ?? undefined}
      aria-valuetext={score == null ? "Not enough data to score" : `${score} out of 100`}
      className="relative mx-auto"
      style={{ width: size, height: size * 0.6 }}
    >
      <svg viewBox="0 0 200 115" className="size-full" aria-hidden>
        <path d={arc} fill="none" className="stroke-canvas" strokeWidth="16" strokeLinecap="round" />
        {score != null && (
          <path
            d={arc}
            fill="none"
            pathLength={100}
            strokeDasharray={`${score} 100`}
            strokeWidth="16"
            strokeLinecap="round"
            className={cn(stroke[tone], "transition-[stroke-dasharray] duration-700")}
          />
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        {score == null ? (
          <span className="text-sm font-medium text-na">{emptyText}</span>
        ) : (
          <span className="font-display text-ink">
            <span className="text-5xl font-bold tracking-tight">{score}</span>
            <span className="text-lg text-ink-muted"> / 100</span>
          </span>
        )}
      </div>
    </div>
  );
}
