import fs from "node:fs";
import { getViewer } from "@/lib/auth";
import { canOpenMomentPhoto } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { photoPath } from "@/lib/photos";

/** Opens only for people who may see the moment right now, and is never kept by the browser. */
export async function GET(_: Request, ctx: RouteContext<"/api/moments/[file]">) {
  const { file } = await ctx.params, headers = { "Cache-Control": "private, no-store" };
  if (!canOpenMomentPhoto(getDb(), await getViewer(), file) || !fs.existsSync(photoPath(file))) return new Response("This photo does not exist.", { status: 404, headers });
  return new Response(fs.readFileSync(photoPath(file)), { headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" } });
}
