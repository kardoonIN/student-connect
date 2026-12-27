import type { Metadata } from "next";
import Link from "next/link";
import { EventList } from "@/components/event-list";
import { Empty, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { all, getDb, type Event } from "@/lib/db";
import { byDay, EVENT_KINDS, postingAs } from "@/lib/events";
import { addDays, longDate, nowIST, todayIST } from "@/lib/format";
import { upcomingEvents } from "@/lib/home";
import { ThisWeek, WeekStrip } from "./week";

export const metadata: Metadata = { title: "Events" };

export default async function Events({ searchParams }: PageProps<"/events">) {
  const db = getDb(), v = await getViewer(), asked = (await searchParams).kind;
  const coming = upcomingEvents(db, v?.user.id ?? null, 366), kinds = EVENT_KINDS.filter(k => coming.some(e => e.kind === k)), kind = kinds.find(k => k === asked);
  const events = coming.filter(e => !kind || e.kind === kind), days = byDay(events), week = days.some(d => d.events.length), later = events.filter(e => e.starts_at.slice(0, 10) >= addDays(todayIST(), 7));
  const canPost = v && postingAs(db, v, "events").length > 0;
  const mine = v ? all<Event>(db, "select * from events where created_by = ? and status in ('pending','rejected') and ends_at >= ? order by starts_at", v.user.id, nowIST()) : [];
  return (
    <Page thing="calendar" title="Events" intro="Posted or checked by the student council." action={canPost && <Link href="/events/new" className="btn">Post an event</Link>}>
      {mine.length > 0 && (
        <Section title="Your events that are not public yet">
          <ul className="rows">{mine.map(e => (
            <li key={e.id}><Link href={`/events/${e.id}`} className="font-semibold hover:underline">{e.title}</Link>{" "}
              <span className={`tag ${e.status === "pending" ? "" : "tag-alert"}`}>{e.status === "pending" ? "Waiting for the council" : "Sent back"}</span>
              <p className="hint">{longDate(e.starts_at)}{e.decision_note && `. Council's note: ${e.decision_note}`}</p></li>
          ))}</ul>
        </Section>
      )}
      {coming.length > 0 && <>
        {kinds.length > 1 && <nav aria-label="Kind of event" className="scroller mb-4 snap-none gap-2">{[undefined, ...kinds].map(k => <Link key={k ?? ""} href={k ? `/events?kind=${k}` : "/events"} scroll={false} replace aria-current={k === kind ? "page" : undefined} className="chip">{k ?? "All"}</Link>)}</nav>}
        <WeekStrip days={days} />
        {week ? <ThisWeek days={days} /> : <p className="mb-8 text-soft">Nothing in the next seven days.</p>}
      </>}
      {(later.length > 0 || !coming.length) && <Section title={coming.length ? "Later" : "Coming up"}>
        {later.length ? <EventList events={later} /> : <Empty action={<Link className="btn btn-line" href="/clubs">See the clubs</Link>}>No events are planned right now. Follow clubs to hear about their next one.</Empty>}
      </Section>}
    </Page>
  );
}
