// Exportación de la tesis a Word (.docx) con la librería `docx`.
// Portada (con logo opcional), resumen/abstract, secciones y referencias.
import { AlignmentType, Document, Footer, HeadingLevel, ImageRun, Packer, PageNumber, Paragraph, TextRun } from "docx";
import { formatRefParts, paragraphs, parseInline, type ThesisProjectData } from "@/lib/thesis-writer";
import { HGL_LOGO_JPEG_BASE64 } from "./logo";

const FONT = "Arial";
const SIZE = 24; // 12 pt
const LINE = 360; // interlineado 1.5

const body = (text: string) =>
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE, after: 160 },
    indent: { firstLine: 567 },
    children: parseInline(text).map((p) => new TextRun({ text: p.text, bold: p.bold, italics: p.italic, font: FONT, size: SIZE })),
  });

const center = (text: string, o: { bold?: boolean; size?: number; after?: number; before?: number; italic?: boolean } = {}) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: o.before ?? 0, after: o.after ?? 120 },
    children: [new TextRun({ text, bold: o.bold, italics: o.italic, font: FONT, size: o.size ?? SIZE })],
  });

const heading = (text: string, pageBreak = true) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: pageBreak,
    spacing: { after: 240 },
    children: [new TextRun({ text, bold: true, font: FONT, size: 28 })],
  });

const isRefsSection = (label: string) => /referencia|bibliograf/i.test(label);

export async function renderThesisDocx(p: ThesisProjectData): Promise<Uint8Array> {
  const c = p.config;
  const style = c.citas || "Vancouver";
  const cover: Paragraph[] = [];
  if (c.logo) {
    cover.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [new ImageRun({ type: "jpg", data: Buffer.from(HGL_LOGO_JPEG_BASE64, "base64"), transformation: { width: 150, height: 150 } })],
      }),
    );
  }
  if (c.inst) cover.push(center(c.inst.toUpperCase(), { bold: true, size: 28 }));
  if (c.facultad) cover.push(center(c.facultad, { size: 24 }));
  if (c.carrera) cover.push(center(c.carrera, { size: 24 }));
  cover.push(center("TESIS", { bold: true, size: 26, before: 600 }));
  cover.push(center(c.titulo || "Título de la tesis", { bold: true, size: 32, before: 240, after: 600 }));
  if (c.autor) cover.push(center("Presenta:", { italic: true }), center(c.autor, { bold: true, after: 360 }));
  if (c.director) cover.push(center("Director(a) / asesor(a) de tesis:", { italic: true }), center(c.director, { after: 360 }));
  cover.push(center([c.ciudad, c.anio].filter(Boolean).join(", "), { before: 600 }));

  const content: Paragraph[] = [];
  // Si la plantilla ya tiene una sección de resumen, el resumen del formulario va ahí (no se duplica).
  const summarySec = p.secs.find((x) => /resumen/i.test(x.label));
  const keywordsPara = () => new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: "Palabras clave: ", bold: true, font: FONT, size: SIZE }), new TextRun({ text: c.keywords, font: FONT, size: SIZE })] });
  if (c.resumen.trim() && !summarySec) {
    content.push(heading("Resumen"));
    paragraphs(c.resumen).forEach((t) => content.push(body(t)));
    if (c.keywords.trim()) content.push(keywordsPara());
  }
  if (c.abstract.trim() && !p.secs.some((x) => /abstract/i.test(x.label))) {
    content.push(heading("Abstract"));
    paragraphs(c.abstract).forEach((t) => content.push(body(t)));
  }

  const refList = () =>
    p.refs.map(
      (r, i) =>
        new Paragraph({
          spacing: { after: 120 },
          indent: { left: 567, hanging: 567 },
          children: [new TextRun({ text: style === "Vancouver" || style === "IEEE" ? `${i + 1}. ` : "", font: FONT, size: SIZE }), ...formatRefParts(r, style).map((part) => new TextRun({ text: part.text, italics: part.italic, font: FONT, size: SIZE }))],
        }),
    );
  let refsPlaced = false;
  for (const s of p.secs) {
    if (s.tag.toUpperCase() === "PORTADA") continue;
    const title = s.tag && s.tag !== "OPT" ? `${s.tag}. ${s.label}` : s.label;
    content.push(heading(title));
    let text = (p.text[s.id] ?? "").trim();
    if (s === summarySec) {
      if (!text) text = c.resumen.trim();
      if (text) {
        paragraphs(text).forEach((t) => content.push(body(t)));
        if (c.keywords.trim()) content.push(keywordsPara());
        if (c.abstract.trim()) {
          content.push(new Paragraph({ spacing: { before: 360, after: 160 }, children: [new TextRun({ text: "Abstract", bold: true, font: FONT, size: SIZE })] }));
          paragraphs(c.abstract).forEach((t) => content.push(body(t)));
        }
        continue;
      }
    }
    if (isRefsSection(s.label) && p.refs.length) {
      text && paragraphs(text).forEach((t) => content.push(body(t)));
      content.push(...refList());
      refsPlaced = true;
    } else if (text) paragraphs(text).forEach((t) => content.push(body(t)));
    else content.push(new Paragraph({ children: [new TextRun({ text: "[Pendiente de redacción]", italics: true, color: "888888", font: FONT, size: SIZE })] }));
  }
  if (p.refs.length && !refsPlaced) {
    content.push(heading("Referencias bibliográficas"));
    content.push(...refList());
  }

  const doc = new Document({
    creator: c.autor || "SCI·VALID AI",
    title: c.titulo || "Tesis",
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      { properties: { page: { margin: { top: 1418, bottom: 1418, left: 1701, right: 1418 } } }, children: cover },
      {
        properties: { page: { margin: { top: 1418, bottom: 1418, left: 1701, right: 1418 } } },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 })] })] }) },
        children: content.length ? content : [body("[Tesis sin contenido todavía]")],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
