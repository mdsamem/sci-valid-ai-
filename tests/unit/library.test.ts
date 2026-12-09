import { describe, expect, it } from "vitest";
import { DEMO_SUMMARIES } from "@/demo/fixtures";
import { filterLibrary, hasActiveFilters, parseLibraryQuery } from "@/lib/library";

describe("parseLibraryQuery", () => {
  it("ignora valores inválidos en lugar de fallar", () => {
    const q = parseLibraryQuery({ minScore: "abc", maxScore: "500", from: "ayer", sort: "hack", status: "x" });
    expect(q).toEqual({ q: undefined, minScore: undefined, maxScore: undefined, from: undefined, to: undefined, specialty: undefined, design: undefined, status: undefined, sort: "newest" });
    expect(hasActiveFilters(q)).toBe(false);
  });
  it("toma el primer valor de parámetros repetidos", () => {
    expect(parseLibraryQuery({ minScore: ["70", "10"] }).minScore).toBe(70);
  });
});

describe("filterLibrary", () => {
  it("filtra por rango de puntuación y excluye los que no tienen score", () => {
    const out = filterLibrary(DEMO_SUMMARIES, parseLibraryQuery({ minScore: "60" }));
    expect(out.every((a) => (a.overallScore ?? 0) >= 60)).toBe(true);
    expect(out.some((a) => a.overallScore == null)).toBe(false);
  });
  it("filtra por especialidad 'none'", () => {
    const out = filterLibrary(DEMO_SUMMARIES, parseLibraryQuery({ specialty: "none" }));
    expect(out.every((a) => a.specialty === null)).toBe(true);
    expect(out.length > 0).toBe(true);
  });
  it("ordena por puntuación descendente", () => {
    const out = filterLibrary(DEMO_SUMMARIES, parseLibraryQuery({ sort: "score_desc", status: "COMPLETED" }));
    const scores = out.map((a) => a.overallScore ?? -1);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });
  it("filtra por fecha inclusiva", () => {
    const out = filterLibrary(DEMO_SUMMARIES, parseLibraryQuery({ from: "2026-11-18", to: "2026-11-24" }));
    expect(out.map((a) => a.id).sort()).toEqual(["demo-2", "demo-3"]);
  });
});
