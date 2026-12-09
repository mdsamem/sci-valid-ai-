import { getDeps } from "@/server/container";
import { exportHandler } from "@/server/handlers/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return exportHandler(getDeps())(req, (await params).id);
}
