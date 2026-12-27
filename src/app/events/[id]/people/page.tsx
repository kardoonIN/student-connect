import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Thing } from "@/components/club";
import { Avatar } from "@/components/avatar";
import { ActionForm, Choice, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { attendees, canSeeEvent, checkIn, getEvent } from "@/lib/events";
import { clock, longDate, nowIST, plural, whoLine } from "@/lib/format";
import { canHelpAtDoor, doorHelpers } from "@/lib/passes";
import { canSeeAttendees } from "@/lib/permissions";
import { waitingCount } from "@/lib/waitlist";
import { helper } from "../../actions";
import { GuestList } from "./guest-list";

export const metadata: Metadata = { title: "Who is coming" };

export default async function People({ params }: PageProps<"/events/[id]/people">) {
  const v = await requireViewer(), db = getDb(), id = Number((await params).id);
  const e = Number.isInteger(id) ? getEvent(db, id, null) : undefined;
  if (!e || !canSeeEvent(v, e)) notFound();
  if (!canSeeAttendees(v, e)) return <NoAccess>Only the organisers of this event can see who is coming.</NoAccess>;
  const guests = attendees(db, v, e), { open, opens, closes } = checkIn(e);
  const helping = doorHelpers(db, e), free = canHelpAtDoor(db, e), running = e.status === "approved" && nowIST() <= closes;
  const queue = waitingCount(db, id);
  const when = (at: string) => `${longDate(at)}, ${clock(at)}`;
  return (
    <Page title="Who is coming" intro={<><Link className="link" href={`/events/${e.id}`}>{e.title}</Link><span className="block">{when(e.starts_at)}</span></>} action={running && <Link className="btn" href={`/events/${e.id}/scan`}>Check passes</Link>}>
      {queue > 0 && running && <p className="card mb-5 p-5"><b>{plural(queue, "person is", "people are")} on the waiting list.</b> A free place is offered to the one who has waited longest.</p>}
      {guests.length ? (
        <GuestList event={e.id} open={open} look={e.palette ? { palette: e.palette, texture: e.texture! } : null}
          guests={guests.map(g => ({ id: g.id, name: g.name, who: whoLine(g), here: !!g.here }))}
          note={open ? "" : e.status !== "approved" ? "This event is not running, so nobody can be marked present." : nowIST() < opens ? `You can mark people present from ${when(opens)}.` : `Marking people present closed on ${when(closes)}.`} />
      ) : <Empty picture={<Thing name="people" />} action={e.club_slug && e.status === "approved" && <Link className="btn" href={`/updates/new?club=${e.club_slug}`}>Post an update about it</Link>}>Nobody has registered yet. Names show here as soon as people press &ldquo;I&rsquo;m going&rdquo;.</Empty>}
      {running && <Section title="Who checks passes" className="mt-10">
        <p className="mb-3.5 max-w-prose text-soft">You and the other organisers can. Add people from the team to help at the door. They can only check passes, and only for this event.</p>
        {helping.length > 0 && <ul className="rows mb-3">{helping.map(p => <li key={p.id} className="flex flex-wrap items-center gap-3"><Avatar id={p.id} name={p.name} size={44} /><span className="min-w-0 flex-1"><b className="block font-semibold">{p.name}</b><span className="hint block">{whoLine(p)}</span></span>
          <ActionForm action={helper} quiet><input type="hidden" name="id" value={e.id} /><input type="hidden" name="person" value={p.id} /><Submit name="on" value="0" className="btn-line btn-small">Take off<span className="sr-only"> {p.name}</span></Submit></ActionForm></li>)}</ul>}
        {free.length > 0 ? <ActionForm action={helper} className="grid gap-6" reset><input type="hidden" name="id" value={e.id} />
          <Choice label="Add a helper" name="person" required defaultValue=""><option value="" disabled>Choose a person</option>{free.map(p => <option key={p.id} value={p.id}>{p.name}, {whoLine(p)}</option>)}</Choice>
          <Submit name="on" value="1" className="sm:justify-self-start">Add helper</Submit></ActionForm>
          : !helping.length && <p className="card p-5">Nobody can be added yet. Helpers are members of the club or accepted volunteers of the fest.</p>}
      </Section>}
    </Page>
  );
}
