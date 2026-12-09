// PaperExtractionService (sin IA): metadatos, resumen y secciones a partir
// de las líneas del PDF. Reglas deterministas; cada campo declara su
// procedencia. Lo que no se encuentra queda en null, no se adivina.

import type { ExtractedPaper } from "@/server/ai/services/contracts";
import type { PdfLine, PdfText } from "@/server/pdf/extract";
import type { Sourced } from "@/types/analysis";

const HEADING = /^(?:\d{1,2}(?:\.\d{1,2})*\.?\s+|[IVX]{1,4}\.\s+)?(abstract|summary|introduction|background|methods?|materials? and methods|patients and methods|methodology|results|findings|discussion|conclusions?|case (?:presentation|report|description)|limitations|references|bibliography|acknowledge?ments?)\s*:?$/i;

export const SECTION_KIND: Record<string, string> = {
  abstract: "abstract",
  summary: "abstract",
  introduction: "introduction",
  background: "introduction",
  method: "methods",
  methods: "methods",
  methodology: "methods",
  "materials and methods": "methods",
  "material and methods": "methods",
  "patients and methods": "methods",
  results: "results",
  findings: "results",
  discussion: "discussion",
  conclusion: "conclusions",
  conclusions: "conclusions",
  "case presentation": "case",
  "case report": "case",
  "case description": "case",
  limitations: "discussion",
  references: "references",
  bibliography: "references",
};

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"'<>]+)/i;
const PMID_RE = /\bPMID\s*:?\s*(\d{4,9})\b/i;
const YEAR_RE = /\b(19[5-9]\d|20[0-4]\d)\b/;

export const sectionKind = (heading: string) => {
  const m = heading.match(HEADING);
  return m ? SECTION_KIND[m[1]!.toLowerCase()] ?? null : null;
};

/** Une líneas en párrafo y deshace guiones de fin de línea ("immuno-\nhisto" → "immunohisto"). */
export function joinLines(lines: string[]): string {
  let out = "";
  for (const l of lines) {
    if (out.endsWith("-") && /^[a-z]/.test(l) && !/\d-$/.test(out)) out = out.slice(0, -1) + l;
    else out = out ? `${out} ${l}` : l;
  }
  return out.replace(/\s+/g, " ").trim();
}

const cleanDoi = (doi: string) => doi.replace(/[.,;:)\]}]+$/, "");

const sourced = <T>(value: T, provenance: Sourced<T>["provenance"], page?: number, quote?: string): Sourced<T> => ({
  value,
  provenance,
  evidence: page != null || quote ? { page, quote } : undefined,
});

/** Título: el bloque de líneas contiguas con la letra más grande en la mitad superior de la página 1. */
function findTitle(lines: PdfLine[]): { text: string; lastIndex: number } | null {
  const first = lines.map((l, i) => ({ ...l, i })).filter((l) => l.page === 1 && l.top < 0.6 && l.text.length > 3);
  if (first.length === 0) return null;
  const bodySize = median(first.map((l) => l.size));
  const max = Math.max(...first.map((l) => l.size));
  if (max < bodySize * 1.25) return null; // nada destaca: no se adivina
  const start = first.find((l) => l.size >= max - 0.5 && !sectionKind(l.text))!;
  const block = [start];
  for (let j = start.i + 1; j < lines.length; j++) {
    const l = lines[j]!;
    if (l.page !== 1 || Math.abs(l.size - start.size) > 0.5) break;
    block.push({ ...l, i: j });
  }
  const text = joinLines(block.map((b) => b.text));
  return text.length >= 10 && text.length <= 400 ? { text, lastIndex: block[block.length - 1]!.i } : null;
}

/** Autores: la línea justo bajo el título si parece una lista de nombres. */
function findAuthors(lines: PdfLine[], afterIndex: number): string[] | null {
  const l = lines[afterIndex + 1];
  if (!l || l.page !== 1 || sectionKind(l.text) || l.text.length > 300) return null;
  const parts = l.text.split(/\s*(?:,|;|\band\b|&)\s*/).map((s) => s.replace(/[\d*†‡§¶]+$/u, "").trim()).filter(Boolean);
  const nameLike = parts.filter((p) => /^\p{Lu}[\p{L}.'-]*(?:\s+\p{Lu}?[\p{L}.'-]+){1,4}$/u.test(p) && !/\d/.test(p));
  return nameLike.length >= 1 && nameLike.length === parts.length ? nameLike : null;
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

export function extractPaper(pdf: PdfText): ExtractedPaper {
  const { lines } = pdf;

  // ── Secciones ──
  const sections: ExtractedPaper["sections"] = [];
  let current: { heading: string; kind: string | null; lines: string[]; pageStart: number } | null = null;
  const front: string[] = [];
  for (const l of lines) {
    // "Abstract: Background..." en la misma línea también cuenta como inicio del resumen.
    const inline = l.text.match(/^(abstract|summary)\s*[:.—-]\s*(.+)$/i);
    if (sectionKind(l.text) || inline) {
      if (current) sections.push({ heading: current.heading, kind: current.kind, text: joinLines(current.lines), pageStart: current.pageStart });
      current = inline
        ? { heading: inline[1]!, kind: "abstract", lines: [inline[2]!], pageStart: l.page }
        : { heading: l.text.replace(/:$/, ""), kind: sectionKind(l.text), lines: [], pageStart: l.page };
    } else if (current) current.lines.push(l.text);
    else front.push(l.text);
  }
  if (current) sections.push({ heading: current.heading, kind: current.kind, text: joinLines(current.lines), pageStart: current.pageStart });

  const refIndex = sections.findIndex((s) => s.kind === "references");
  const bodySections = refIndex >= 0 ? sections.slice(0, refIndex) : sections;
  const referencesText = refIndex >= 0 ? sections.slice(refIndex).map((s) => s.text).join("\n") : "";

  // ── Metadatos ──
  const title = findTitle(lines);
  const authors = title ? findAuthors(lines, title.lastIndex) : null;
  const firstPage = pdf.pages[0] ?? "";
  // DOI y PMID: primero en la portada; las referencias se excluyen para no tomar el de un artículo citado.
  const bodyForIds = [firstPage, ...bodySections.map((s) => s.text)].join("\n");
  const doiLine = lines.find((l) => l.page === 1 && DOI_RE.test(l.text));
  const doiMatch = (doiLine?.text ?? bodyForIds).match(DOI_RE);
  const pmidMatch = bodyForIds.match(PMID_RE);
  const yearLine = lines.find((l) => l.page === 1 && l.top < 0.3 && YEAR_RE.test(l.text) && !DOI_RE.test(l.text));
  const abstract = sections.find((s) => s.kind === "abstract");

  const fullText = pdf.pages.join("\n\f\n");

  return {
    title: title
      ? sourced(title.text, "PDF_TEXT", 1)
      : pdf.metadataTitle
        ? sourced(pdf.metadataTitle, "PDF_TEXT", undefined, "PDF document properties")
        : sourced(null, "PDF_TEXT"),
    authors: authors ? sourced(authors, "HEURISTIC", 1) : sourced([], "HEURISTIC"),
    // La revista no se deduce del texto: la aportará Crossref a partir del DOI (Fase 8).
    journal: sourced(null, "PDF_TEXT"),
    year: yearLine ? sourced(Number(yearLine.text.match(YEAR_RE)![1]), "HEURISTIC", 1, yearLine.text.slice(0, 160)) : sourced(null, "HEURISTIC"),
    doi: doiMatch ? sourced(cleanDoi(doiMatch[1]!).toLowerCase(), "PDF_TEXT", doiLine?.page) : sourced(null, "PDF_TEXT"),
    pmid: pmidMatch ? sourced(pmidMatch[1]!, "PDF_TEXT") : sourced(null, "PDF_TEXT"),
    abstract: abstract?.text ? sourced(abstract.text.slice(0, 6000), "PDF_TEXT", abstract.pageStart) : sourced(null, "PDF_TEXT"),
    sections: bodySections.filter((s) => s.kind !== "abstract"),
    frontMatter: joinLines(front),
    bodyText: sections.length ? bodySections.filter((s) => s.kind !== "abstract").map((s) => s.text).join("\n\n") : joinLines(front),
    referencesText,
    fullText,
    pageCount: pdf.pageCount,
    pages: pdf.pages,
  };
}
