import { getDeps } from "@/server/container";
import { retryHandler } from "@/server/handlers/analyses";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return retryHandler(getDeps())(req, (await params).id);
}
