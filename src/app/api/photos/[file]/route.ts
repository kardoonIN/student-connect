import fs from "node:fs";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { photoPath } from "@/lib/photos";
import { canServePhoto } from "@/lib/posts";

/** The address stops working when the post is taken down, or for someone who may not see it. */
export async function GET(_: Request, ctx: RouteContext<"/api/photos/[file]">) {
  const { file } = await ctx.params;
  if (!canServePhoto(getDb(), file, await getViewer()) || !fs.existsSync(photoPath(file))) return new Response("This photo does not exist.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(fs.readFileSync(photoPath(file)), { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300" } });
}
