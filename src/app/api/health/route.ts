import { runDiagnostics } from "@/server/diagnostics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/health — estado del despliegue sin secretos (solo sí/no).
export async function GET() {
  const report = await runDiagnostics();
  return new Response(JSON.stringify(report, null, 2), {
    status: report.ok ? 200 : 503,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
