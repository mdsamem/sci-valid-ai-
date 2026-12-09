import { describe, expect, it } from "vitest";
import { DEMO_SUMMARIES } from "@/demo/fixtures";
import { compareAnalyses, methodologicalQuality, parseCompareIds } from "@/lib/compare";

const get = (id: string) => DEMO_SUMMARIES.find((a) => a.id === id)!;

describe("compareAnalyses", () => {
  it("elige el de mayor calidad metodológica y explica por qué", () => {
    const v = compareAnalyses([get("demo-3"), get("demo")]);
    expect(v.winnerId).toBe("demo");
    expect(v.explanation.includes("methodology")).toBe(true);
  });
  it("declara empate si la diferencia es menor de 3 puntos", () => {
    const a = get("demo");
    const b = { ...a, id: "x", scores: { ...a.scores, methodology: (a.scores.methodology ?? 0) - 2 } };
    expect(compareAnalyses([a, b]).winnerId).toBeNull();
  });
  it("no compara con datos metodológicos insuficientes", () => {
    const v = compareAnalyses([get("demo"), get("demo-4")]);
    expect(v.winnerId).toBeNull();
    expect(methodologicalQuality(get("demo-4").scores)).toBeNull();
  });
});

describe("parseCompareIds", () => {
  it("deduplica y limita a 4", () => {
    expect(parseCompareIds(["a", "b", "a", "c", "d", "e"])).toEqual(["a", "b", "c", "d"]);
    expect(parseCompareIds("a,b")).toEqual(["a", "b"]);
    expect(parseCompareIds(undefined)).toEqual([]);
  });
});
