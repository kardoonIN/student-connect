import fs from "node:fs";
import { canSeeAuditionPhoto } from "@/lib/auditions";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isPhotoName, photoPath } from "@/lib/photos";

/** A photo in an application. Only its sender and the club's audition team can open it, so it is never kept by shared caches. */
export async function GET(_: Request, ctx: RouteContext<"/api/auditions/[file]">) {
  const { file } = await ctx.params;
  if (!isPhotoName(file) || !canSeeAuditionPhoto(getDb(), await getViewer(), file) || !fs.existsSync(photoPath(file))) return new Response("This photo does not exist.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(fs.readFileSync(photoPath(file)), { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
}
