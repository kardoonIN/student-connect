import fs from "node:fs";
import { Readable } from "node:stream";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { openPaper } from "@/lib/study";

const SAFE = { "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" };

export async function GET(_: Request, ctx: RouteContext<"/api/papers/[id]">) {
  const { id } = await ctx.params;
  const r = openPaper(getDb(), await getViewer(), Number(id));
  if ("error" in r) return new Response(r.error, { status: r.status, headers: SAFE });
  return new Response(Readable.toWeb(fs.createReadStream(r.file)) as ReadableStream, {
    headers: { ...SAFE, "Content-Type": "application/pdf", "Content-Length": String(r.size), "Content-Disposition": `inline; filename="${r.name}"` },
  });
}
