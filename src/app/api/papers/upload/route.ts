import { getDeps } from "@/server/container";
import { uploadHandler } from "@/server/handlers/analyses";

export const runtime = "nodejs";
export const maxDuration = 60; // inspección del PDF

export const POST = (req: Request) => uploadHandler(getDeps())(req);
