import { getDeps } from "@/server/container";
import { getDraftHandler } from "@/server/handlers/thesis-writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return getDraftHandler(getDeps())(req, (await params).id);
}
