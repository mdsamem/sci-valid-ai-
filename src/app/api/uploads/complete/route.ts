import { getDeps } from "@/server/container";
import { completeHandler } from "@/server/handlers/direct-upload";

export const runtime = "nodejs";
export const maxDuration = 60; // descarga + inspección del PDF

export const POST = (req: Request) => completeHandler(getDeps())(req);
