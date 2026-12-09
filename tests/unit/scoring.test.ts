import { describe, expect, it } from "vitest";
import { computeScore } from "@/server/scoring/scoring";

const full = {
  methodology: 91, statistics: 84, bias: 79, internalValidity: 90,
  externalValidity: 86, originality: 93, clinicalRelevance: 90, globalRelevance: 87,
};

describe("computeScore", () => {
  it("combina dimensiones de forma determinista", () => {
    const r = computeScore({ design: "RANDOMIZED_CONTROLLED_TRIAL", dimensions: full, criticalConcerns: 0 });
    expect(r).toMatchObject({ overallScore: 87, evidenceLevel: "High-quality evidence" });
  });

  it("el diseño limita el nivel de evidencia", () => {
    const r = computeScore({ design: "CASE_SERIES", dimensions: full, criticalConcerns: 0 });
    expect(r.evidenceLevel).toBe("Very low-quality evidence");
  });

  it("no puntúa si falta demasiada información", () => {
    const r = computeScore({
      design: "PROGNOSTIC_MODEL",
      dimensions: { ...full, methodology: null, statistics: null, bias: null },
      criticalConcerns: 0,
    });
    expect(r.overallScore).toBeNull();
  });

  it("penaliza alertas críticas con tope", () => {
    const r = computeScore({ design: "RANDOMIZED_CONTROLLED_TRIAL", dimensions: full, criticalConcerns: 10 });
    expect(r.overallScore).toBe(87 - 15);
  });
});
