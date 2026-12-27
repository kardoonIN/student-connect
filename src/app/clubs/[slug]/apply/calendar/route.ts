import { auditionById, myApplication } from "@/lib/auditions";
import { getViewer } from "@/lib/auth";
import { getDb, one, type AuditionSlot } from "@/lib/db";
import { icsFile } from "@/lib/events";

/** The person's own audition time as a calendar entry. */
export async function GET(req: Request, ctx: RouteContext<"/clubs/[slug]/apply/calendar">) {
  const db = getDb(), v = await getViewer(), { slug } = await ctx.params, a = auditionById(db, Number(new URL(req.url).searchParams.get("a")));
  const mine = v && a && a.slug === slug ? myApplication(db, v.user.id, a.id) : undefined, s = mine?.slot_id ? one<AuditionSlot>(db, "select * from audition_slots where id = ?", mine.slot_id) : undefined;
  if (!a || !s) return new Response("You have no audition time here.", { status: 404 });
  return new Response(icsFile({ id: `audition-${a.id}-${s.id}`, title: `${a.club} audition`, about: a.prepare, venue: s.venue, starts_at: s.starts_at, ends_at: s.ends_at, status: "approved" }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="audition-${a.id}.ics"`, "Cache-Control": "private, no-store" },
  });
}
