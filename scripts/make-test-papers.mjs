// Genera artículos SINTÉTICOS para probar la extracción y la clasificación.
// No son estudios reales: el contenido es inventado y lo declara en el pie.
// Uso: node scripts/make-test-papers.mjs  (requiere pdf-lib, devDependency)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

const OUT = process.argv[2] ?? path.join(path.dirname(new URL(import.meta.url).pathname), "..", "tests", "fixtures", "papers");
const FOOTER = "Synthetic test document generated for SCI-VALID AI. Not a real study.";

function wrap(text, font, size, width) {
  const out = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

async function paper(file, p) {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54;
  let page = doc.addPage([W, H]);
  let y = H - M;
  const pages = [page];
  const footer = (pg) => pg.drawText(FOOTER, { x: M, y: 24, size: 7, font: reg });

  const draw = (text, { size = 10, font = reg, x = M, width = W - 2 * M, gap = 3 } = {}) => {
    for (const l of wrap(text, font, size, width)) {
      if (y < M + 20) {
        footer(page);
        page = doc.addPage([W, H]);
        pages.push(page);
        y = H - M;
      }
      page.drawText(l, { x, y, size, font });
      y -= size + gap;
    }
  };

  if (p.journalLine) draw(p.journalLine, { size: 8 });
  y -= 10;
  draw(p.title, { size: 18, font: bold, gap: 6 });
  y -= 4;
  draw(p.authors, { size: 10 });
  if (p.affiliation) draw(p.affiliation, { size: 8 });
  if (p.ids) draw(p.ids, { size: 8 });
  y -= 10;
  if (p.abstract) {
    draw("Abstract", { size: 12, font: bold });
    draw(p.abstract, { size: 9.5 });
    y -= 8;
  }
  if (p.keywords) draw(`Keywords: ${p.keywords}`, { size: 8.5 });
  y -= 8;

  if (p.twoColumn) {
    // Dos columnas: se escribe la columna izquierda completa y luego la derecha (orden real de muchas revistas).
    const colW = (W - 2 * M - 18) / 2;
    const top = y;
    const cols = [[], []];
    p.sections.forEach((s, i) => cols[i < Math.ceil(p.sections.length / 2) ? 0 : 1].push(s));
    cols.forEach((sections, c) => {
      y = top;
      for (const s of sections) {
        draw(s.heading, { size: 11, font: bold, x: M + c * (colW + 18), width: colW });
        draw(s.text, { size: 9, x: M + c * (colW + 18), width: colW });
        y -= 6;
      }
    });
  } else {
    for (const s of p.sections) {
      draw(s.heading, { size: 11, font: bold });
      draw(s.text, { size: 9.5 });
      y -= 6;
    }
  }
  pages.forEach(footer);
  doc.setTitle(p.metaTitle ?? "");
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, file), await doc.save({ useObjectStreams: false }));
}

const filler = (topic) =>
  `${topic} `.repeat(1) +
  "The data were collected using standardized forms and reviewed by two investigators. Discrepancies were resolved by consensus. ".repeat(2);

await paper("diagnostic-ihc-pathology.pdf", {
  journalLine: "Synthetic Journal of Surgical Pathology 2024;12(3):101-110",
  title: "Diagnostic accuracy of PD-L1 immunohistochemistry (clone 22C3) in lung adenocarcinoma biopsies compared with resection specimens",
  authors: "A. Example, B. Sample, C. Placeholder",
  affiliation: "Department of Pathology, Example University Hospital",
  ids: "https://doi.org/10.5555/synthetic.0001",
  abstract:
    "Background: Small biopsies are often the only tissue available. We assessed the diagnostic accuracy of PD-L1 immunohistochemistry on biopsies, using the paired resection specimen as the reference standard. Methods: Retrospective study of 212 paired cases reported according to STARD. Staining used clone 22C3 on an automated platform with external and internal controls; tumour proportion score cutoffs of 1% and 50% were prespecified. Results: Sensitivity was 0.86 and specificity 0.91 at the 1% cutoff; the area under the ROC curve was 0.92. Inter-observer agreement was substantial (kappa 0.78). Conclusions: Biopsy PD-L1 testing showed good agreement with resections.",
  keywords: "immunohistochemistry; PD-L1; biopsy; diagnostic accuracy; WHO classification",
  twoColumn: true,
  sections: [
    { heading: "1. Introduction", text: filler("Histopathology and immunohistochemistry guide therapy in lung cancer. The WHO classification of thoracic tumours defines adenocarcinoma subtypes.") },
    { heading: "2. Materials and Methods", text: filler("Haematoxylin and eosin (H&E) slides were reviewed. Tissue microarray cores were not used. Sensitivity, specificity and predictive values were calculated with 95% confidence intervals.") },
    { heading: "3. Results", text: filler("Positive predictive value was 0.88 and negative predictive value 0.90. Lymphovascular invasion was recorded in resections.") },
    { heading: "4. Discussion", text: filler("Our results support biopsy testing, although tumour heterogeneity remains a limitation.") },
    { heading: "References", text: "1. Example A. A randomized controlled trial of something else. Synthetic J. 2020. 2. Sample B. Meta-analysis of other things. Synthetic J. 2021." },
  ],
});

await paper("rct.pdf", {
  journalLine: "Synthetic Clinical Trials Journal. 2023;8:55-63",
  title: "Early versus delayed mobilisation after abdominal surgery: a randomised controlled trial",
  authors: "D. Author, E. Writer and F. Researcher",
  ids: "PMID: 99999901",
  abstract:
    "Objective: To compare early with delayed mobilisation. Design: Multicentre, double-blind, randomised controlled trial reported following CONSORT. Patients were randomly assigned (1:1) with allocation concealment by a central web system. Results: 320 participants were randomised; the primary outcome occurred in 18% vs 27% (risk difference -9%, 95% CI -18 to -1). Conclusion: Early mobilisation reduced complications.",
  sections: [
    { heading: "Introduction", text: filler("Postoperative complications are common.") },
    { heading: "Methods", text: filler("Randomisation used permuted blocks. Outcome assessors were blinded. Analysis followed intention-to-treat.") },
    { heading: "Results", text: filler("Baseline characteristics were balanced between arms.") },
    { heading: "Discussion", text: filler("The trial supports early mobilisation.") },
    { heading: "Conclusions", text: "Early mobilisation is safe." },
  ],
});

await paper("case-report.pdf", {
  journalLine: "Synthetic Case Reports in Pathology, 2022",
  title: "Primary sclerosing epithelioid fibrosarcoma of the kidney: a case report",
  authors: "G. Clinician, H. Resident",
  abstract: "We report a case of a 54-year-old woman with a renal mass. Histology showed epithelioid cells in a sclerotic stroma; immunohistochemistry was positive for MUC4. The diagnosis was confirmed by FISH.",
  sections: [
    { heading: "Introduction", text: filler("This entity is rare.") },
    { heading: "Case presentation", text: filler("A 54-year-old woman presented with flank pain. We present a case with histopathology and immunohistochemistry.") },
    { heading: "Discussion", text: filler("The differential diagnosis includes several entities.") },
  ],
});

await paper("meta-analysis.pdf", {
  title: "Ki-67 index and survival in breast cancer: a systematic review and meta-analysis",
  authors: "I. Reviewer, J. Analyst, K. Statistician",
  ids: "DOI: 10.5555/synthetic.0004",
  abstract:
    "Methods: We searched MEDLINE and Embase following PRISMA; the protocol was registered in PROSPERO. Randomized controlled trials and cohort studies were eligible. Hazard ratios were pooled with random-effects models; heterogeneity was assessed with I2. Results: 41 studies were included. High Ki-67 was associated with worse survival (pooled HR 1.9). Conclusions: Ki-67 is prognostic.",
  sections: [
    { heading: "Introduction", text: filler("Ki-67 immunohistochemistry is widely used.") },
    { heading: "Methods", text: filler("Two reviewers screened records. Risk of bias was assessed. A forest plot summarised estimates.") },
    { heading: "Results", text: filler("Funnel plot asymmetry suggested publication bias.") },
    { heading: "Discussion", text: filler("Heterogeneity was substantial.") },
  ],
});

await paper("prognostic-model.pdf", {
  journalLine: "Synthetic Oncology Reports 2025; 3: e17",
  title: "Development and validation of a nomogram to predict recurrence after resection of colorectal liver metastases",
  authors: "L. Modeler, M. Surgeon, N. Pathologist",
  abstract:
    "We developed a prognostic model in a retrospective cohort of 540 patients and validated it in 210 patients. Predictors included tumour budding, margin status and perineural invasion. Discrimination (C-index 0.74) and calibration were assessed. Reporting followed TRIPOD.",
  sections: [
    { heading: "Introduction", text: filler("Recurrence is frequent.") },
    { heading: "Patients and Methods", text: filler("Cox regression with bootstrap internal validation was used. Pathological TNM stage was recorded.") },
    { heading: "Results", text: filler("The nomogram showed good calibration in the validation cohort.") },
    { heading: "Discussion", text: filler("External validation is needed.") },
  ],
});

await paper("no-headings.pdf", {
  title: "Observations on specimen handling in a regional laboratory",
  authors: "O. Observer",
  sections: [{ heading: "", text: filler("This document has no standard section headings and no abstract.") }],
});

console.log("written to", OUT);
