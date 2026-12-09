import { getDeps } from "@/server/container";
import { presignHandler } from "@/server/handlers/direct-upload";

export const runtime = "nodejs";

export const POST = (req: Request) => presignHandler(getDeps())(req);
