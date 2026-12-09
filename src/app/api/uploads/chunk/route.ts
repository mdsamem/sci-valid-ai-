import { getDeps } from "@/server/container";
import { chunkHandler } from "@/server/handlers/direct-upload";

export const runtime = "nodejs";

export const PUT = (req: Request) => chunkHandler(getDeps())(req);
