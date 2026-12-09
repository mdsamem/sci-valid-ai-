// Concordancia entre el juicio experto y el de SCI·VALID (Fase 9).
// Escala ordinal de 4 niveles; kappa ponderado cuadrático (Cohen), que
// penaliza más los desacuerdos lejanos (alta vs muy baja) que los vecinos.

export const LEVELS = ["VERY_LOW", "LOW", "MODERATE", "HIGH"] as const;
export type Level = (typeof LEVELS)[number];

export function confusionMatrix(expert: Level[], system: Level[]): number[][] {
  const m = LEVELS.map(() => LEVELS.map(() => 0));
  expert.forEach((e, i) => m[LEVELS.indexOf(e)]![LEVELS.indexOf(system[i]!)]!++);
  return m;
}

export function quadraticWeightedKappa(expert: Level[], system: Level[]): number | null {
  const n = expert.length;
  if (n === 0 || n !== system.length) return null;
  const k = LEVELS.length;
  const O = confusionMatrix(expert, system);
  const rows = O.map((r) => r.reduce((a, b) => a + b, 0));
  const cols = LEVELS.map((_, j) => O.reduce((a, r) => a + r[j]!, 0));
  let num = 0;
  let den = 0;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const w = ((i - j) / (k - 1)) ** 2;
      num += w * O[i]![j]!;
      den += (w * rows[i]! * cols[j]!) / n;
    }
  }
  return den === 0 ? (num === 0 ? 1 : null) : 1 - num / den;
}

export function agreement(expert: Level[], system: Level[]) {
  const n = expert.length;
  const d = expert.map((e, i) => Math.abs(LEVELS.indexOf(e) - LEVELS.indexOf(system[i]!)));
  return {
    n,
    exact: n ? d.filter((x) => x === 0).length / n : null,
    withinOne: n ? d.filter((x) => x <= 1).length / n : null,
    kappa: quadraticWeightedKappa(expert, system),
  };
}

export function meanAbsoluteError(a: number[], b: number[]): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  return a.reduce((s, x, i) => s + Math.abs(x - b[i]!), 0) / a.length;
}

/** Lectura informal habitual del kappa (Landis y Koch). */
export function interpretKappa(k: number | null): string {
  if (k == null) return "not computable";
  if (k < 0.2) return "slight";
  if (k < 0.4) return "fair";
  if (k < 0.6) return "moderate";
  if (k < 0.8) return "substantial";
  return "almost perfect";
}

/** Mapea el nivel de evidencia de SCI·VALID ("High-quality evidence"…) a la escala ordinal. */
export function levelFromEvidence(label: string | null): Level | null {
  if (!label) return null;
  if (/^very low/i.test(label)) return "VERY_LOW";
  if (/^low/i.test(label)) return "LOW";
  if (/^moderate/i.test(label)) return "MODERATE";
  if (/^high/i.test(label)) return "HIGH";
  return null;
}
