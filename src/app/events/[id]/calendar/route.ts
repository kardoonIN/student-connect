import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canSeeEvent, getEvent, icsFile } from "@/lib/events";

export async function GET(_: Request, ctx: RouteContext<"/events/[id]/calendar">) {
  const id = Number((await ctx.params).id), e = Number.isInteger(id) ? getEvent(getDb(), id, null) : undefined;
  if (!e || !canSeeEvent(await getViewer(), e)) return new Response("This event does not exist.", { status: 404 });
  return new Response(icsFile(e), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="event-${e.id}.ics"`, "Cache-Control": "private, no-store" },
  });
}
