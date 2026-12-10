import { z } from "zod";
import type { SpecialtyModule, SpecialtyReview } from "@/specialties/types";
import { BASE_RULES } from "../context";
import { arr, enumOf, nullable, obj, str } from "../schema";
import { runStructured, type ServiceContext } from "./run";
import { zOptText } from "./zod-common";

// PathologyService: rellena los campos del módulo de Anatomía Patológica
// (y de cualquier especialidad futura) a partir de su propia definición.

const ASSESSMENTS = ["ADEQUATE", "PARTIAL", "NOT_REPORTED", "NOT_APPLICABLE"] as const;

export async function reviewSpecialty(ctx: ServiceContext, module: SpecialtyModule, input: string): Promise<SpecialtyReview> {
  const keys = module.sections.flatMap((s) => s.fields.map((f) => f.key));
  const schema = obj({
    fields: arr(
      obj({
        key: enumOf(keys),
        reported: nullable(str("What the paper reports for this item, briefly and faithfully (one or two sentences, under 300 characters); null if not reported")),
        assessment: enumOf(ASSESSMENTS, "ADEQUATE reported adequately, PARTIAL incompletely, NOT_REPORTED missing, NOT_APPLICABLE not relevant to this study"),
        note: nullable(str("Optional short comment")),
      }),
      `Exactly one entry for each key: ${keys.join(", ")}`,
    ),
  });
  const zOut = z.object({
    fields: z
      .array(z.object({ key: z.enum(keys as [string, ...string[]]), reported: zOptText(400), assessment: z.enum(ASSESSMENTS), note: zOptText(300) }))
      .refine((xs) => keys.every((k) => xs.filter((x) => x.key === k).length === 1), "must contain each key exactly once"),
  });
  const instructions = `${BASE_RULES}
Task: specialty review for ${module.name} (anatomic pathology). For each item, report what the paper states and whether it is adequately reported.
Items by section: ${module.sections.map((s) => `${s.title}: ${s.fields.map((f) => `${f.key} (${f.label})`).join(", ")}`).join(" | ")}.
For immunohistochemistry consider antibody, clone, vendor/platform, antigen retrieval, positive/negative controls, scoring system, cutoff and its justification, and inter-observer reproducibility. For oncologic items use the edition of TNM / WHO classification cited by the paper; do not assume one.`;

  const out = await runStructured(ctx, { purpose: "pathology", instructions, input, schema, schemaName: "pathology_review", zod: zOut });
  return {
    specialtySlug: module.slug,
    schemaVersion: module.schemaVersion,
    provenance: "LLM",
    sections: module.sections.map((s) => ({
      key: s.key,
      title: s.title,
      fields: s.fields.map((f) => {
        const x = out.fields.find((y) => y.key === f.key)!;
        return { key: f.key, label: f.label, reported: x.reported, assessment: x.assessment, ...(x.note ? { note: x.note } : {}) };
      }),
    })),
  };
}
