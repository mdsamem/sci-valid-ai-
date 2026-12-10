import { getDeps } from "@/server/container";
import { createDraftHandler } from "@/server/handlers/thesis-writer";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return createDraftHandler(getDeps())(req, (await params).id);
}
