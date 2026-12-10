import { getDeps } from "@/server/container";
import { exportProjectHandler } from "@/server/handlers/thesis-writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return exportProjectHandler(getDeps())(req, (await params).id);
}
