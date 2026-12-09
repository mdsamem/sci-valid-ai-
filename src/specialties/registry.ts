import type { SpecialtyModule } from "./types";
import { pathologyModule } from "./pathology/module";

/** Registro de especialidades. Para añadir una: importar su módulo aquí. */
export const SPECIALTIES: readonly SpecialtyModule[] = [pathologyModule];

export function getSpecialty(slug: string): SpecialtyModule | undefined {
  return SPECIALTIES.find((s) => s.slug === slug);
}

export function detectSpecialties(text: string) {
  return SPECIALTIES.map((s) => ({ slug: s.slug, ...s.detect(text) })).filter((d) => d.matches);
}
