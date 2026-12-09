import { getDeps } from "@/server/container";
import { startChunkedHandler } from "@/server/handlers/direct-upload";

export const runtime = "nodejs";

export const POST = (req: Request) => startChunkedHandler(getDeps())(req);
