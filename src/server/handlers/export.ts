import { getDemoAnalysis, isDemoId } from "@/demo/fixtures";
import { apiError } from "@/server/http";
import { toAnalysisView } from "@/server/mappers/analysis-view";
import { renderDocx } from "@/server/report/docx";
import { buildReportModel } from "@/server/report/model";
import { renderPdf } from "@/server/report/pdf";
import { authenticate } from "./auth";
import type { AppDeps } from "./deps";

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

/** Nombre de archivo seguro: letras, dígitos, espacios, punto, guion y guion bajo. */
export function exportFilename(title: string | null, ext: keyof typeof TYPES) {
  const base = (title ?? "paper").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `SCI-VALID report - ${base || "paper"}.${ext}`;
}

/** GET /api/analyses/:id/export?format=pdf|docx — solo el dueño (o los ejemplos). */
export const exportHandler = (d: AppDeps) => async (req: Request, id: string) => {
  const auth = await authenticate(req, d);
  if (!auth) return apiError(401, "Your session has expired. Please sign in again.", "unauthorized");
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "pdf" && format !== "docx") return apiError(400, "Format must be pdf or docx.", "validation");

  let view;
  if (isDemoId(id)) view = getDemoAnalysis(id);
  else {
    const found = await d.repos.analyses.findWithPaper(id, auth.session.user.id);
    view = found ? toAnalysisView(found) : undefined;
  }
  if (!view) return apiError(404, "Analysis not found.", "not_found");
  if (view.status !== "COMPLETED") return apiError(409, "The analysis has not finished yet.", "conflict");

  const model = buildReportModel(view, d.now?.() ?? new Date());
  const bytes = format === "pdf" ? await renderPdf(model) : await renderDocx(model);
  const name = exportFilename(view.paper.title, format);
  // ArrayBuffer exacto: evita el desajuste de tipos Uint8Array/BodyInit de TypeScript ≥5.7.
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Response(body, {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
      ...(auth.setCookie && { "Set-Cookie": auth.setCookie }),
    },
  });
};
