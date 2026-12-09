import { describe, expect, it } from "vitest";
import { agreement, confusionMatrix, interpretKappa, levelFromEvidence, meanAbsoluteError, quadraticWeightedKappa, type Level } from "@/server/calibration/stats";

describe("concordancia experto vs sistema", () => {
  const expert: Level[] = ["HIGH", "HIGH", "MODERATE", "LOW", "VERY_LOW", "MODERATE", "LOW", "HIGH"];
  const system: Level[] = ["HIGH", "MODERATE", "MODERATE", "LOW", "LOW", "HIGH", "VERY_LOW", "HIGH"];

  it("kappa ponderado cuadrático coincide con el cálculo de referencia (NumPy: 0.774648)", () => {
    expect(Number(quadraticWeightedKappa(expert, system)!.toFixed(6))).toBe(0.774648);
    expect(quadraticWeightedKappa(expert, expert)).toBe(1);
    expect(quadraticWeightedKappa([], [])).toBeNull();
  });

  it("acuerdo exacto, a un nivel y matriz", () => {
    expect(agreement(expert, system)).toMatchObject({ n: 8, exact: 0.5, withinOne: 1 });
    expect(confusionMatrix(["HIGH"], ["LOW"])[3]).toEqual([0, 1, 0, 0]);
    expect(interpretKappa(0.774648)).toBe("substantial");
  });

  it("utilidades", () => {
    expect(meanAbsoluteError([80, 60], [70, 65])).toBe(7.5);
    expect(levelFromEvidence("Moderate-quality evidence")).toBe("MODERATE");
    expect(levelFromEvidence("Very low-quality evidence")).toBe("VERY_LOW");
    expect(levelFromEvidence(null)).toBeNull();
  });
});
