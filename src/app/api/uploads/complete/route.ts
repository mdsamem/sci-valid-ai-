import { getDeps } from "@/server/container";
import { completeChunkedHandler, completeHandler } from "@/server/handlers/direct-upload";

export const runtime = "nodejs";
export const maxDuration = 60; // reunir partes + inspección del PDF

export const POST = (req: Request) => {
  const d = getDeps();
  return (d.env.UPLOAD_MODE === "chunked" ? completeChunkedHandler(d) : completeHandler(d))(req);
};
