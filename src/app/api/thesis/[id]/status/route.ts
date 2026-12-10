import { getDeps } from "@/server/container";
import { thesisStatusHandler } from "@/server/handlers/thesis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return thesisStatusHandler(getDeps())(req, (await params).id);
}
