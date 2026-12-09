import { getDeps } from "@/server/container";
import { statusHandler } from "@/server/handlers/analyses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return statusHandler(getDeps())(req, (await params).id);
}
