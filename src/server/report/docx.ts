// ReportService (3/3): Word (.docx) con la librería `docx`.
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { Block, ReportModel } from "./model";

const BRAND = "173F6E";
const MUTED = "5B6B80";
const BANNER: Record<ReportModel["banner"]["kind"], { fill: string; color: string }> = {
  sample: { fill: "F1ECFC", color: "6D4AC4" },
  no_ai: { fill: "FDF3E2", color: "A8660A" },
  ai: { fill: "EEF4FB", color: "1D4F8A" },
};
const border = { style: BorderStyle.SINGLE, size: 4, color: "E3E8EF" };
const borders = { top: border, bottom: border, left: border, right: border };

const cell = (text: string, opts: { bold?: boolean; width: number; header?: boolean }) =>
  new TableCell({
    width: { size: Math.round(opts.width * 100), type: WidthType.PERCENTAGE },
    borders,
    shading: opts.header ? { type: ShadingType.CLEAR, color: "auto", fill: "F6F8FB" } : undefined,
    children: [new Paragraph({ children: [new TextRun({ text, bold: opts.bold, size: 18, color: opts.header ? MUTED : undefined })] })],
  });

function block(b: Block): (Paragraph | Table)[] {
  switch (b.kind) {
    case "paragraph":
      return [new Paragraph({ children: [new TextRun({ text: b.text, size: 20 })], spacing: { after: 120 } })];
    case "note":
      return [new Paragraph({ children: [new TextRun({ text: b.text, size: 18, italics: true, color: MUTED })], spacing: { after: 120 } })];
    case "list":
      return b.items.map((t) => new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: t, size: 19 })], spacing: { after: 60 } }));
    case "kv":
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: b.rows.map(([k, v]) => new TableRow({ children: [cell(k, { bold: true, width: 0.32, header: true }), cell(v, { width: 0.68 })] })),
        }),
        new Paragraph({ text: "" }),
      ];
    case "table":
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ tableHeader: true, children: b.head.map((h, i) => cell(h, { bold: true, header: true, width: b.widths[i]! })) }),
            ...b.rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, { width: b.widths[i]! })) })),
          ],
        }),
        new Paragraph({ text: "" }),
      ];
  }
}

export async function renderDocx(model: ReportModel): Promise<Uint8Array> {
  const banner = BANNER[model.banner.kind];
  const generated = new Date(model.generatedAt).toISOString().slice(0, 10);
  const doc = new Document({
    creator: "SCI·VALID AI",
    title: `SCI·VALID report — ${model.title}`,
    styles: { default: { document: { run: { font: "Calibri" } } } },
    sections: [
      {
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                children: [
                  new TextRun({ text: `${model.disclaimer} Generated ${generated}. Page `, size: 15, color: MUTED }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 15, color: MUTED }),
                  new TextRun({ text: " of ", size: 15, color: MUTED }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({ children: [new TextRun({ text: "SCI·VALID REPORT", bold: true, size: 18, color: BRAND })] }),
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: model.title, bold: true, size: 32 })] }),
          new Paragraph({ children: [new TextRun({ text: model.subtitle, size: 18, color: MUTED })], spacing: { after: 200 } }),
          new Paragraph({
            shading: { type: ShadingType.CLEAR, color: "auto", fill: banner.fill },
            children: [new TextRun({ text: model.banner.text, bold: true, size: 19, color: banner.color })],
            spacing: { after: 240 },
          }),
          ...model.sections.flatMap((s) => [
            new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: `${s.number}. ${s.title}`, color: BRAND })], spacing: { before: 240, after: 120 } }),
            ...s.blocks.flatMap(block),
          ]),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
