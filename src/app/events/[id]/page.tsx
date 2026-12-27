import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Sculpture, Thing } from "@/components/club";
import { ActionForm, Submit } from "@/components/form";
import { Roll } from "@/components/moving";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canCancelEvent, canEditEvent, canSeeEvent, checkIn, getEvent, knownGoing, placesLeft, waitingChange } from "@/lib/events";
import { clock, longDate, nowIST, plural } from "@/lib/format";
import { checksEvent, eventPass } from "@/lib/passes";
import { canSeeAttendees, isVerified } from "@/lib/permissions";
import { palette, studio } from "@/lib/posters";
import { whoLooksAfter } from "@/lib/roles";
import { myWait, until } from "@/lib/waitlist";
import { cancel, going, queue } from "../actions";
import { Share } from "../share";

async function load(params: Promise<{ id: string }>) {
  const v = await getViewer(), id = Number((await params).id);
  const e = Number.isInteger(id) ? getEvent(getDb(), id, v?.user.id ?? null) : undefined;
  if (!e || !canSeeEvent(v, e)) notFound();
  return { v, e };
}
export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  return { title: (await load(params)).e.title };
}

/** An event is a ticket: the club's stage on top, a tear line, then the facts and the button. */
export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { v, e } = await load(params);
  const now = nowIST(), over = e.ends_at < now;
  const status = e.status === "pending" ? "Waiting for the council to approve" : e.status === "rejected" ? "Sent back by the council" : e.status === "cancelled" ? "Cancelled" : over ? "This event is over" : e.starts_at <= now ? "Happening now" : e.mine ? "You are going" : null;
  const [day, month, year] = longDate(e.starts_at).split(" ");
  const known = e.status === "approved" ? knownGoing(getDb(), v, e.id) : [], names = known.slice(0, 3).map(p => p.name), rest = known.length - names.length;
  const know = rest ? `${names.join(", ")} and ${rest} more` : names.join(", ").replace(/, ([^,]*)$/, " and $1");
  const wait = myWait(getDb(), v, e.id), left = placesLeft(e), full = left === 0 && !e.mine && !wait?.offered_until;
  const db = getDb(), pass = e.status === "approved" && checkIn(e).closes >= now ? eventPass(db, v, e.id) : undefined, checks = e.status === "approved" && checkIn(e).closes >= now && checksEvent(db, v, e);
  const fg = e.palette ? palette(e.palette).fg : "var(--on-marker)";
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <article className="mx-auto grid max-w-md drop-shadow-xl md:max-w-5xl md:grid-cols-[1.1fr_1fr]">
        <div className="relative flex min-h-84 flex-col justify-between gap-8 overflow-hidden rounded-[2rem] p-6 md:min-h-136 md:p-9" style={{ ...(e.palette ? studio(e.palette) : { background: "var(--marker)" }), color: fg }}>
          <div className="absolute top-[2%] -right-[14%] w-[72%] md:-right-[8%] md:w-[62%]">{e.palette ? <Sculpture club={{ palette: e.palette, texture: e.texture! }} eager /> : <Thing name="calendar" small={false} />}</div>
          <p className="display relative font-bold"><span className="block text-[6.5rem]/[.8] tracking-[-.025em] md:text-[9rem]/[.8]">{day}</span><span className="mt-3 block text-xl">{month}<br />{year}</span></p>
          <div className="relative">
            <h1 className="max-w-[14ch]">{e.title}</h1>
            <p className="mt-2 text-lg">{e.club_slug ? <>By <Link className="link" href={`/clubs/${e.club_slug}`}>{e.club_name}</Link></> : "By the student council"}{e.fest_slug && <>, for <Link className="link" href={`/fests/${e.fest_slug}`}>{e.fest_name}</Link></>}</p>
          </div>
        </div>
        <div className="relative rounded-[2rem] bg-paper p-6 md:flex md:flex-col md:p-9">
          <span aria-hidden className="absolute inset-x-8 top-0 border-t-2 border-dashed border-line md:inset-x-auto md:inset-y-8 md:left-0 md:border-t-0 md:border-l-2" />
          {status && <p className={`mb-4 inline-block self-start rounded-[1.25rem] px-4 py-2 leading-5 font-semibold ${e.status === "cancelled" || e.status === "rejected" ? "bg-alert/12 text-alert" : e.mine || e.starts_at <= now ? "bg-good/13 text-good" : "bg-wash"}`}>{status}</p>}
          {e.status === "pending" && <p className="mb-4">{whoLooksAfter(getDb(), e.wing)}</p>}
          {canEditEvent(v, e) && waitingChange(e) && <p className="mb-4">A change to this event waits for the council. Everyone still sees the details below.</p>}
          {e.decision_note && <p className="mb-4">The council says: {e.decision_note}</p>}
          <dl className="mb-6 grid grid-cols-2 gap-5 [&_dd]:text-lg/6 [&_dd]:font-semibold [&_dt]:text-soft">
            <div><dt>Time</dt><dd><span className="whitespace-nowrap">{clock(e.starts_at)} to</span> <span className="whitespace-nowrap">{clock(e.ends_at)}</span>{e.ends_at.slice(0, 10) !== e.starts_at.slice(0, 10) && " the next day"}</dd>
              {/* A plain link, because this address gives a file and not a page. */}
              {e.status === "approved" && !over && <dd className="text-base!"><a className="link inline-flex min-h-11 items-center" href={`/events/${e.id}/calendar`} download>Add to calendar</a></dd>}</div>
            <div><dt>Venue</dt><dd>{e.venue}</dd></div>
            {e.kind && <div><dt>Kind</dt><dd>{e.kind}</dd></div>}
            {(e.going > 0 || left !== null) && <div><dt>Going</dt><dd>{e.going ? <span className="tabular-nums"><Roll n={e.going} /> {e.going === 1 ? "person" : "people"}</span> : "No one yet"}</dd>{left !== null && e.status === "approved" && !over && <dd className="text-base!">{wait?.offered_until ? "One is held for you" : left ? `${plural(left, "place")} left` : "Full"}</dd>}</div>}
            {known.length > 0 && <div className="col-span-2 flex items-center gap-3"><dt className="sr-only">People you know</dt>
              <dd className="flex -space-x-3.5 *:ring-3 *:ring-paper">{known.slice(0, 3).map(p => <Avatar key={p.id} id={p.id} name={p.name} />)}</dd><dd className="min-w-0 text-base/5!">You know {know}</dd></div>}
          </dl>
          <p className="mb-8 max-w-prose whitespace-pre-line">{e.about}</p>
          <div className="grid gap-3 md:mt-auto">
            {pass && <Link href={`/events/${e.id}/pass`} className="btn min-h-14 text-lg">{pass.used ? "You are checked in" : "Show my pass"}</Link>}
            {checks && <Link href={`/events/${e.id}/scan`} className="btn min-h-14 text-lg">Check passes</Link>}
            {e.status === "approved" && !over && (!v ? <Link href={`/signin?next=/events/${e.id}`} className="btn min-h-14 text-lg">Sign in to register</Link>
              : isVerified(v) && !pass?.used && <>
                {wait && <p className="rounded-[1.25rem] bg-wash px-5 py-4">{wait.offered_until ? <><b>A place is yours until {until(wait.offered_until)}.</b> After that, the next person is asked.</> : <><b>You are number {wait.ahead + 1} on the waiting list.</b> You get an alert when a place is yours.</>}</p>}
                {!(full && (wait || e.starts_at <= now)) && <ActionForm action={full ? queue : going} quiet><input type="hidden" name="id" value={e.id} />{full ? <Submit name="in" value="1" className="min-h-14 w-full text-lg">Join the waiting list</Submit>
                  : <Submit name="going" value={e.mine ? "0" : "1"} className={`min-h-14 w-full text-lg ${e.mine ? "btn-line" : ""}`} confirm={e.mine && left === 0 ? "Give up your place? It goes to the next person on the waiting list." : undefined}>{e.mine ? "I can't go" : wait ? "Take the place" : "I'm going"}</Submit>}</ActionForm>}
                {full && e.starts_at <= now && <p className="rounded-[1.25rem] bg-wash px-5 py-4 font-semibold">All places are taken.</p>}
                {wait && <ActionForm action={queue} quiet><input type="hidden" name="id" value={e.id} /><Submit name="in" value="0" className="btn-line w-full">{wait.offered_until ? "No thanks" : "Leave the waiting list"}</Submit></ActionForm>}
              </>)}
            {e.status === "approved" && !over && <Share title={e.title} />}
            {canSeeAttendees(v, e) && (e.status === "approved" || e.going > 0) && <Link href={`/events/${e.id}/people`} className="btn btn-line">{"Guest list and helpers"}</Link>}
            {canEditEvent(v, e) && <Link href={`/events/${e.id}/edit`} className="btn btn-line">Change event</Link>}
            {canCancelEvent(v, e) && <ActionForm action={cancel}><input type="hidden" name="id" value={e.id} /><Submit className="btn-danger w-full" confirm="Cancel this event? Everyone who registered will be told.">Cancel event</Submit></ActionForm>}
          </div>
        </div>
      </article>
    </div>
  );
}
