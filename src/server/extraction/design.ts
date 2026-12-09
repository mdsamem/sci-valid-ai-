// StudyDesignService (sin IA): clasificación por frases indicadoras,
// ponderadas por dónde aparecen (título > resumen > cuerpo). La
// bibliografía se excluye. Devuelve las frases encontradas para que el
// médico vea POR QUÉ se eligió el diseño, y "UNKNOWN" si la señal es débil.

import type { DesignEvidence, ExtractedPaper, StudyDesignResult } from "@/server/ai/services/contracts";
import { detectSpecialties } from "@/specialties/registry";
import type { ConfidenceLevel, StudyDesign } from "@/types/analysis";

type Rule = { re: RegExp; w: number };

const RULES: Partial<Record<StudyDesign, Rule[]>> = {
  META_ANALYSIS: [
    { re: /\bmeta-?analys[ie]s\b/i, w: 4 },
    { re: /\bpooled (?:estimates?|analysis|hazard|odds|hr|or|rr)\b/i, w: 2 },
    { re: /\bforest plot\b/i, w: 2 },
    { re: /\b(?:i2|i²|i-squared)\b/i, w: 1 },
    { re: /\brandom-effects?\b/i, w: 1 },
  ],
  SYSTEMATIC_REVIEW: [
    { re: /\bsystematic(?:ally)? review(?:ed)?\b/i, w: 4 },
    { re: /\bPRISMA\b/, w: 3 },
    { re: /\bPROSPERO\b/, w: 2 },
    { re: /\b(?:MEDLINE|Embase|Cochrane Library|Web of Science|Scopus)\b/, w: 1 },
  ],
  RANDOMIZED_CONTROLLED_TRIAL: [
    { re: /\brandomi[sz]ed,? (?:controlled |clinical |double-blind |placebo-controlled |multicentre |multicenter )*trial\b/i, w: 4 },
    { re: /\brandomly (?:assigned|allocated)\b/i, w: 3 },
    { re: /\ballocation concealment\b/i, w: 2 },
    { re: /\bCONSORT\b/, w: 3 },
    { re: /\bdouble-blind(?:ed)?\b/i, w: 1 },
    { re: /\bintention-to-treat\b/i, w: 1 },
  ],
  NON_RANDOMIZED_TRIAL: [
    { re: /\bsingle-arm\b/i, w: 3 },
    { re: /\bnon-?randomi[sz]ed (?:controlled )?trial\b/i, w: 4 },
    { re: /\bphase (?:I|II|1|2)\b(?:\/II)? (?:clinical )?trial\b/i, w: 2 },
    { re: /\bopen-label\b/i, w: 1 },
  ],
  DIAGNOSTIC_ACCURACY: [
    { re: /\bdiagnostic (?:accuracy|performance)\b/i, w: 4 },
    { re: /\bsensitivity\b[^.]{0,60}\bspecificity\b/i, w: 3 },
    { re: /\b(?:positive|negative) predictive values?\b/i, w: 2 },
    { re: /\breference standard\b/i, w: 2 },
    { re: /\b(?:ROC|receiver operating characteristic)\b/i, w: 1 },
    { re: /\bSTARD\b/, w: 3 },
    { re: /\bQUADAS(?:-2)?\b/, w: 2 },
  ],
  PROGNOSTIC_MODEL: [
    { re: /\b(?:prognostic|prediction|predictive|risk) (?:model|score|tool)\b/i, w: 3 },
    { re: /\bnomogram\b/i, w: 4 },
    { re: /\b(?:C-index|C-statistic|concordance index)\b/i, w: 2 },
    { re: /\bcalibration\b/i, w: 1 },
    { re: /\bTRIPOD\b/, w: 3 },
    { re: /\bdevelop(?:ment|ed)? and (?:internal |external )?validat(?:ion|ed)\b/i, w: 2 },
  ],
  PROSPECTIVE_COHORT: [
    { re: /\bprospective(?:ly)? (?:cohort|study|collected|enrolled|followed)\b/i, w: 3 },
    { re: /\bprospective cohort\b/i, w: 2 },
  ],
  RETROSPECTIVE_COHORT: [
    { re: /\bretrospective(?:ly)? (?:cohort|study|review|analysis|analy[sz]ed|reviewed)\b/i, w: 3 },
    { re: /\bretrospective cohort\b/i, w: 2 },
    { re: /\bhazard ratios?\b/i, w: 1 },
  ],
  CASE_CONTROL: [
    { re: /\bcase[- ]control\b/i, w: 4 },
    { re: /\bmatched controls?\b/i, w: 2 },
  ],
  CROSS_SECTIONAL: [
    { re: /\bcross-sectional\b/i, w: 4 },
    { re: /\bprevalence\b/i, w: 1 },
  ],
  CASE_REPORT: [
    { re: /\bcase report\b/i, w: 4 },
    { re: /\bwe (?:report|present|describe) (?:a|the) (?:case|patient)\b/i, w: 4 },
    { re: /\b\d{1,3}-year-old (?:man|woman|male|female|boy|girl|patient)\b/i, w: 1 },
  ],
  CASE_SERIES: [
    { re: /\bcase series\b/i, w: 4 },
    { re: /\bwe (?:report|present|describe) (?:\d+|two|three|four|five|six|seven|eight|nine|ten) (?:cases|patients)\b/i, w: 3 },
  ],
  NARRATIVE_REVIEW: [
    { re: /\bnarrative review\b/i, w: 4 },
    { re: /\b(?:in this|this) review\b/i, w: 2 },
    { re: /\bstate of the art\b/i, w: 1 },
  ],
  GUIDELINE: [
    { re: /\b(?:clinical practice )?guidelines?\b(?=[^.]{0,40}\brecommend)/i, w: 3 },
    { re: /\bconsensus (?:statement|recommendations?)\b/i, w: 4 },
    { re: /\bexpert panel\b/i, w: 2 },
  ],
  LABORATORY_VALIDATION: [
    { re: /\b(?:analytic(?:al)?|assay) validation\b/i, w: 4 },
    { re: /\binter-?(?:observer|rater|laboratory) (?:agreement|reproducibility|concordance|variability)\b/i, w: 2 },
    { re: /\b(?:kappa|κ)\b/i, w: 1 },
    { re: /\bconcordance (?:between|with)\b/i, w: 2 },
    { re: /\b(?:laboratory-developed test|LDT)\b/i, w: 3 },
  ],
  BASIC_SCIENCE: [
    { re: /\bcell lines?\b/i, w: 2 },
    { re: /\bin vitro\b/i, w: 2 },
    { re: /\b(?:xenograft|murine|mice)\b/i, w: 2 },
    { re: /\b(?:knock-?down|knock-?out|western blot)\b/i, w: 2 },
  ],
};

const LOCATION_WEIGHT = { title: 3, abstract: 2, body: 1 } as const;

const GUIDELINES: Partial<Record<StudyDesign, string[]>> = {
  RANDOMIZED_CONTROLLED_TRIAL: ["CONSORT"],
  NON_RANDOMIZED_TRIAL: ["TREND"],
  PROSPECTIVE_COHORT: ["STROBE"],
  RETROSPECTIVE_COHORT: ["STROBE"],
  CASE_CONTROL: ["STROBE"],
  CROSS_SECTIONAL: ["STROBE"],
  DIAGNOSTIC_ACCURACY: ["STARD"],
  PROGNOSTIC_MODEL: ["TRIPOD"],
  SYSTEMATIC_REVIEW: ["PRISMA"],
  META_ANALYSIS: ["PRISMA"],
  CASE_REPORT: ["CARE"],
};

const TUMOUR_MARKER = /\b(?:biomarker|marker|immunohistochem\w*|expression)\b/i;

function snippet(text: string, index: number, len: number) {
  const start = Math.max(0, index - 70);
  const end = Math.min(text.length, index + len + 70);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}

function pageOf(pages: string[], needle: string): number | undefined {
  const i = pages.findIndex((p) => p.replace(/\s+/g, " ").includes(needle));
  return i >= 0 ? i + 1 : undefined;
}

export function classifyStudyDesign(paper: ExtractedPaper): StudyDesignResult {
  const sources = [
    { location: "title" as const, text: paper.title.value ?? "" },
    { location: "abstract" as const, text: paper.abstract.value ?? "" },
    // Sin resumen detectado, la portada hace de resumen.
    { location: paper.abstract.value ? ("body" as const) : ("abstract" as const), text: paper.abstract.value ? paper.bodyText : paper.frontMatter },
    ...(paper.abstract.value ? [] : [{ location: "body" as const, text: paper.bodyText === paper.frontMatter ? "" : paper.bodyText }]),
  ];

  const scores = new Map<StudyDesign, number>();
  const evidence = new Map<StudyDesign, DesignEvidence[]>();

  for (const [design, rules] of Object.entries(RULES) as [StudyDesign, Rule[]][]) {
    let total = 0;
    const ev: DesignEvidence[] = [];
    for (const rule of rules) {
      for (const src of sources) {
        const m = rule.re.exec(src.text);
        if (!m) continue;
        total += rule.w * LOCATION_WEIGHT[src.location];
        const quote = snippet(src.text, m.index, m[0].length);
        ev.push({ term: m[0], location: src.location, quote, page: src.location === "title" ? 1 : pageOf(paper.pages, m[0]) });
      }
    }
    if (total > 0) {
      scores.set(design, total);
      evidence.set(design, ev);
    }
  }

  // Precedencias: un metaanálisis suele ser también revisión sistemática;
  // un modelo pronóstico se construye sobre una cohorte.
  const bump = (winner: StudyDesign, over: StudyDesign[]) => {
    if (!scores.has(winner)) return;
    for (const d of over) if ((scores.get(d) ?? 0) > 0) scores.set(winner, scores.get(winner)! + Math.min(scores.get(d)!, 6));
  };
  const absorb = (winner: StudyDesign, over: StudyDesign[]) => {
    bump(winner, over);
    over.forEach((d) => scores.delete(d));
  };
  if ((scores.get("META_ANALYSIS") ?? 0) >= 8) absorb("META_ANALYSIS", ["SYSTEMATIC_REVIEW"]);
  if ((scores.get("PROGNOSTIC_MODEL") ?? 0) >= 8) absorb("PROGNOSTIC_MODEL", ["RETROSPECTIVE_COHORT", "PROSPECTIVE_COHORT"]);
  if ((scores.get("SYSTEMATIC_REVIEW") ?? 0) >= 8) scores.delete("NARRATIVE_REVIEW");

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const specialties = detectSpecialties(`${paper.title.value ?? ""}\n${paper.abstract.value ?? ""}\n${paper.bodyText}`);
  const pathology = specialties.find((s) => s.slug === "pathology");

  const base = {
    specialtySlug: pathology ? "pathology" : null,
    specialtyTerms: pathology?.matchedTerms ?? [],
  };

  if (!top || top[1] < 4) {
    return { ...base, design: { value: "UNKNOWN", provenance: "HEURISTIC" }, reportingGuidelines: [], confidence: "VERY_LOW", evidence: top ? evidence.get(top[0])! : [], alternative: null };
  }

  const margin = second ? top[1] / second[1] : Infinity;
  const confidence: ConfidenceLevel = top[1] >= 12 && margin >= 1.8 ? "HIGH" : top[1] >= 8 && margin >= 1.3 ? "MODERATE" : "LOW";
  const design = top[0];

  const guidelines = [...(GUIDELINES[design] ?? [])];
  // REMARK: estudios pronósticos de marcadores tumorales (frecuentes en Patología).
  const prognosticLike = ["PROGNOSTIC_MODEL", "RETROSPECTIVE_COHORT", "PROSPECTIVE_COHORT"].includes(design);
  if (prognosticLike && pathology && TUMOUR_MARKER.test(`${paper.title.value} ${paper.abstract.value}`)) guidelines.push("REMARK");

  const seen = new Set<string>();
  const ev = evidence
    .get(design)!
    .sort((a, b) => LOCATION_WEIGHT[b.location] - LOCATION_WEIGHT[a.location])
    .filter((e) => !seen.has(e.quote) && seen.add(e.quote))
    .slice(0, 6);
  return {
    ...base,
    design: { value: design, provenance: "HEURISTIC", evidence: ev[0] ? { quote: ev[0].quote, page: ev[0].page } : undefined },
    reportingGuidelines: guidelines,
    confidence,
    evidence: ev,
    alternative: second && margin < 1.5 ? second[0] : null,
  };
}
