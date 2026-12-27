import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TicketPass } from "@/components/ticket-pass";
import { Empty, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getEvent } from "@/lib/events";
import { clock, longDate, whoLine } from "@/lib/format";
import { eventPass } from "@/lib/passes";

export const metadata: Metadata = { title: "My pass" };

export default async function MyEventPass({ params }: PageProps<"/events/[id]/pass">) {
  const id = Number((await params).id), v = await getViewer(), db = getDb();
  if (!v) redirect(`/signin?next=/events/${id}/pass`);
  const pass = Number.isInteger(id) ? eventPass(db, v, id) : undefined, e = pass && getEvent(db, id, v.user.id);
  if (!pass || !e || e.status !== "approved") return <Page title="My pass"><Empty action={<Link href={pass ? "/events" : `/events/${id}`} className="btn">{pass ? "See events" : "Open the event"}</Link>}>{pass ? "This event is not running." : "You have no pass for this event. Press “I'm going” on its page to get one."}</Empty></Page>;
  return (
    <TicketPass pass={pass} title={e.title} line={<>{longDate(e.starts_at)}, {clock(e.starts_at)}<br />{e.venue}</>} name={v.user.name} who={whoLine(v.user)} look={e.palette ? { palette: e.palette, texture: e.texture! } : null}>
      <Link href={`/events/${id}`} className="btn btn-line">About the event</Link>
    </TicketPass>
  );
}
