import { getDeps } from "@/server/container";
import { thesisRetryHandler } from "@/server/handlers/thesis";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return thesisRetryHandler(getDeps())(req, (await params).id);
}
