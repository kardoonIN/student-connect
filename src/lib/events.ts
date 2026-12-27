import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { ACTIVE } from "./chat";
import { hallTaken } from "./clashes";
import { all, audit, notify, one, run, type DB, type Event } from "./db";
import { addDays, clock, longDate, nowIST, plural, todayIST } from "./format";
import { halls } from "./halls";
import type { Person } from "./people";
import { canCreateEvent, canInClub, canSeeAttendees, headsWing, isCoordinator, isCouncil, isVerified, type Power, type Viewer } from "./permissions";
import { capOffers, HELD, moveQueue } from "./waitlist";

export const EVENT_KINDS = ["Workshop", "Performance", "Talk", "Competition", "Trip", "Meeting", "Other"] as const;
export type EventFull = Event & { club_name: string | null; club_slug: string | null; fest_name: string | null; fest_slug: string | null; palette: string | null; texture: string | null; going: number; mine: number; /** Places held for people from the queue. */ held: number };

export const getEvent = (db: DB, id: number, viewerId: number | null) => one<EventFull>(db,
  `select e.*, c.name club_name, c.slug club_slug, f.name fest_name, f.slug fest_slug, coalesce(c.palette, f.palette) palette, coalesce(c.texture, f.texture) texture,
     (select count(*) from rsvps r where r.event_id = e.id) going, ${HELD} held,
     exists(select 1 from rsvps r where r.event_id = e.id and r.user_id = ?) mine
   from events e left join clubs c on c.id = e.club_id left join fests f on f.id = e.fest_id where e.id = ?`, viewerId, id);
/** Places still free, or null when anyone can come. */
export const placesLeft = (e: Pick<EventFull, "places" | "going" | "held">) => (e.places === null ? null : Math.max(e.places - e.going - e.held, 0));

/** Events of the next seven days by day. One that began earlier and is still on counts for today. */
export function byDay<T extends Pick<Event, "starts_at">>(events: T[], today = todayIST()) {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((day, i) => ({ day, events: events.filter(e => { const d = e.starts_at.slice(0, 10); return d === day || (i === 0 && d < today); }) }));
}

/** Approved and cancelled events are public. Others are for the organisers and the council. */
export const canSeeEvent = (v: Viewer | null, e: Event) =>
  e.status === "approved" || e.status === "cancelled" || (isVerified(v) && (e.created_by === v.user.id || isCoordinator(v, e.club_id) || isCouncil(v)));
export const canCancelEvent = (v: Viewer | null, e: Event) =>
  (e.status === "approved" || e.status === "pending") && e.ends_at >= nowIST() && (canSeeAttendees(v, e) || headsWing(v, e.wing));

/** Clubs this person can act for with one power. The council can also post events in its own name. */
export function postingAs(db: DB, v: Viewer, power: Power): { slug: string; name: string }[] {
  const clubs = all<{ id: number; slug: string; name: string }>(db, "select id, slug, name from clubs where status = 'active' order by name").filter(c => canInClub(v, c.id, power));
  return [...clubs.map(({ slug, name }) => ({ slug, name })), ...(power === "events" && isCouncil(v) ? [{ slug: "", name: "Student council" }] : [])];
}
/** A club's event belongs to the club's wing. A council event belongs to the wing of the person who posts it. */
const wingOf = (db: DB, v: Viewer, clubId: number | null) =>
  clubId ? one<{ wing: string }>(db, "select wing from clubs where id = ?", clubId)!.wing : v.roles.find(r => r.role === "general_secretary" || r.role === "joint_secretary")?.wing ?? null;
/** Who this person can post events as. `live` means it is public at once, because nobody has to check it. */
export const eventDesks = (db: DB, v: Viewer) => postingAs(db, v, "events").map(a => ({ ...a, live: headsWing(v, wingOf(db, v, clubIdFrom(db, a.slug))) }));
export function clubIdFrom(db: DB, slug: string): number | null {
  if (!slug) return null;
  const c = one<{ id: number }>(db, "select id from clubs where slug = ? and status = 'active'", slug);
  if (!c) throw new UserError("Choose who is organising this.");
  return c.id;
}

/** What can be changed about an event. Who organises it always stays the same. */
export type EventDetails = Pick<Event, "title" | "about" | "venue" | "starts_at" | "ends_at" | "kind" | "places" | "fest_id">;
/** The council's halls, then venues people can already see, so that a hall is written the same way each time. */
export const knownVenues = (db: DB) => [...new Set([...halls(db).map(h => h.name), ...all<{ venue: string }>(db, "select trim(venue) venue from events where status = 'approved' and venue not like '[%' group by trim(venue) collate nocase order by count(*) desc limit 60").map(e => e.venue)])];
/** The version that waits for the council, or null. */
export const waitingChange = (e: Pick<Event, "status" | "changes" | "starts_at">): EventDetails | null => (e.status === "approved" && e.changes && e.starts_at > nowIST() ? JSON.parse(e.changes) : null);
/** SQL: event `e` needs an answer from the council, because it is new or because a change waits. */
export const waitsSql = () => `(e.status = 'pending' or (e.status = 'approved' and e.changes != '' and e.starts_at > '${nowIST()}'))`;
/** The organisers and the General Secretary of the wing, until the event starts. */
export const canEditEvent = (v: Viewer | null, e: Event) => e.status !== "cancelled" && e.starts_at > nowIST() && (canSeeAttendees(v, e) || headsWing(v, e.wing));

const stamp = z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
const Details = z.object({
  title: z.string().trim().min(4, "Give the event a title.").max(90, "Keep the title under 90 characters."),
  about: z.string().trim().min(10, "Say what will happen at the event.").max(2000, "Keep the details under 2000 characters."),
  venue: z.string().trim().min(2, "Enter the venue.").max(90),
  day: z.iso.date("Choose the date."),
  from: z.iso.time("Choose the start time."),
  to: z.iso.time("Choose the end time."),
  kind: z.union([z.literal(""), z.enum(EVENT_KINDS)], "Choose what kind of event it is.").default(""),
  places: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(5000)], "Enter the number of places, from 1 to 5000, or leave it empty.").default(null),
  fest: z.string().default(""),
});

/** When and where, from the boxes of the form. An end time at or before the start means the event runs past midnight. */
export const slotOf = (db: DB, d: { day: string; from: string; to: string; venue: string; fest: string }): Pick<EventDetails, "venue" | "starts_at" | "ends_at" | "fest_id"> => ({
  venue: d.venue, starts_at: stamp.parse(`${d.day}T${d.from.slice(0, 5)}`), ends_at: stamp.parse(`${d.to.slice(0, 5) <= d.from.slice(0, 5) ? addDays(d.day, 1) : d.day}T${d.to.slice(0, 5)}`),
  fest_id: (d.fest && one<{ id: number }>(db, "select id from fests where slug = ?", d.fest)?.id) || null,
});
function details(db: DB, input: FormData | Record<string, unknown>): EventDetails {
  const d = parse(Details, input), slot = slotOf(db, d), starts = slot.starts_at;
  allow(starts > nowIST(), "The event has to start in the future.");
  allow(d.day <= addDays(todayIST(), 366), "Choose a date within the next year.");
  allow(!d.fest || !!slot.fest_id, "Choose a fest from the list.");
  return { title: d.title, about: d.about, kind: d.kind, places: d.places, ...slot };
}

/** Stops when an approved event already has this hall, unless the person says that both can use it. Returns words for the record. */
function checkHall(db: DB, v: Viewer, d: EventDetails, input: FormData | Record<string, unknown>, except = 0): string {
  const taken = hallTaken(db, v, d, except);
  if (!taken.length) return "";
  allow(!!parse(z.object({ anyway: z.string().default("") }), input).anyway, `${taken[0].title} has this hall at that time. Choose another time or venue. If both can use it, tick the box and send again.`);
  return `, shares the hall with ${taken.map(c => c.title).join(", ")}`;
}

export function createEvent(db: DB, v: Viewer, input: FormData | Record<string, unknown>) {
  const clubId = clubIdFrom(db, parse(z.object({ club: z.string().default("") }), input).club);
  allow(canCreateEvent(v, clubId), "Only this club's coordinators can post its events.");
  const d = details(db, input), wing = wingOf(db, v, clubId), live = headsWing(v, wing), shares = checkHall(db, v, d, input);
  const { lastInsertRowid } = run(db, "insert into events (club_id, wing, title, about, starts_at, ends_at, venue, created_by, status, decided_by, kind, places, fest_id) values (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    clubId, wing, d.title, d.about, d.starts_at, d.ends_at, d.venue, v.user.id, live ? "approved" : "pending", live ? v.user.id : null, d.kind, d.places, d.fest_id);
  const id = Number(lastInsertRowid);
  audit(db, v.user.id, live ? "Published event" : "Created event", `event ${id}`, d.title + shares);
  if (live) tellFollowers(db, id);
  else tellCouncil(db, v, wing, `New event to check: ${d.title}`);
  return id;
}

function tellCouncil(db: DB, v: Viewer, wing: string | null, text: string) {
  for (const c of all<{ user_id: number }>(db, `select distinct r.user_id from roles r where r.role in ('general_secretary','joint_secretary') and (r.wing is null or ?1 is null or r.wing = ?1)
      and r.user_id != ?2 and ${ACTIVE}`, wing, v.user.id))
    notify(db, c.user_id, text, "/council?tab=events");
}

const FIELDS = ["title", "about", "venue", "starts_at", "ends_at", "kind", "places", "fest_id"] as const;
/** What differs between two versions, in words. */
export function whatChanged(old: EventDetails, d: EventDetails): string[] {
  const names = { title: "title", about: "details", venue: "venue", starts_at: "time", ends_at: "time", kind: "kind", places: "places", fest_id: "fest" };
  return [...new Set(FIELDS.filter(f => old[f] !== d[f]).map(f => f === "starts_at" && old[f].slice(0, 10) !== d[f].slice(0, 10) ? "date" : names[f]))];
}
const write = (db: DB, id: number, d: EventDetails) => run(db, "update events set title = ?, about = ?, venue = ?, starts_at = ?, ends_at = ?, kind = ?, places = ?, fest_id = ?, changes = '' where id = ?",
  d.title, d.about, d.venue, d.starts_at, d.ends_at, d.kind, d.places, d.fest_id, id);

/** Puts a new version of a public event in place. Tells the people who are going when the title, time or venue moved, and returns how many were told. */
export function publishChange(db: DB, e: Event, d: EventDetails, by: number): number {
  write(db, e.id, d);
  capOffers(db, { id: e.id, starts_at: d.starts_at });
  moveQueue(db, e.id); // There may be more places now.
  if (!["title", "venue", "starts_at", "ends_at"].some(f => e[f as "title"] !== d[f as "title"])) return 0;
  // An old "Today" alert may name the wrong time or place. A right one comes on the day.
  run(db, "delete from notifications where link = ? and text like 'Today: %'", `/events/${e.id}`);
  const going = all<{ user_id: number }>(db, "select user_id from rsvps where event_id = ?1 and user_id != ?2 union select user_id from event_waits where event_id = ?1 and user_id != ?2", e.id, by);
  for (const r of going)
    notify(db, r.user_id, `Changed: ${d.title} is now on ${longDate(d.starts_at)}, ${clock(d.starts_at)} to ${clock(d.ends_at)}, at ${d.venue}.`, `/events/${e.id}`);
  return going.length;
}

/**
 * Changes an event. The General Secretary's change is live at once. Anyone else's waits for the council,
 * and until then everyone still sees the version the council approved.
 */
export function editEvent(db: DB, v: Viewer, eventId: number, input: FormData | Record<string, unknown>) {
  const e = getEvent(db, eventId, v.user.id);
  allow(!!e && canEditEvent(v, e), "You cannot change this event.");
  const d = details(db, input), changed = whatChanged(e, d), live = headsWing(v, e.wing);
  if (d.places !== null && d.places < e.going) throw new UserError(`${plural(e.going, "person is", "people are")} already going. Enter at least ${e.going} places, or leave it empty.`);
  if (!changed.length && e.status !== "rejected") {
    if (!e.changes) return "Nothing is different, so nothing was changed.";
    run(db, "update events set changes = '', edits = edits + 1 where id = ?", e.id);
    audit(db, v.user.id, "Took back event change", `event ${e.id}`, e.title);
    return "The waiting change is taken back. The event stays as it is.";
  }
  const shares = e.status === "rejected" || changed.some(c => ["venue", "time", "date"].includes(c)) ? checkHall(db, v, d, input, e.id) : "";
  run(db, "update events set edits = edits + 1, changed_by = ? where id = ?", live ? null : v.user.id, e.id);
  audit(db, v.user.id, live || e.status !== "approved" ? "Changed event" : "Asked to change event", `event ${e.id}`, `${d.title}: ${changed.join(", ") || "sent again"}${shares}`);
  if (e.status !== "approved") {
    write(db, e.id, d);
    run(db, "update events set status = 'pending', decided_by = null, decision_note = '' where id = ?", e.id);
    tellCouncil(db, v, e.wing, `${e.status === "rejected" ? "Event sent again" : "Event changed before you checked it"}: ${d.title}`);
    return "Saved. The council will check it.";
  }
  if (live) return publishChange(db, e, d, v.user.id) ? "Event changed. Everyone who is going has been told." : "Event changed.";
  run(db, "update events set changes = ? where id = ?", JSON.stringify(d), e.id);
  tellCouncil(db, v, e.wing, `Event change to check: ${e.title}`);
  return "Sent to the council. Until they approve it, people see the old details.";
}

/** Tells a club's followers about an event that has just become public. */
export function tellFollowers(db: DB, eventId: number) {
  const e = one<Event & { club: string | null }>(db, "select e.*, c.name club from events e left join clubs c on c.id = e.club_id where e.id = ?", eventId)!;
  for (const f of all<{ user_id: number }>(db, "select user_id from follows where club_id = ? and user_id != ?", e.club_id, e.created_by))
    notify(db, f.user_id, `${e.club}: ${e.title} on ${longDate(e.starts_at)}.`, `/events/${e.id}`, "clubs");
}

export function toggleGoing(db: DB, v: Viewer, eventId: number, join: boolean) {
  allow(isVerified(v), "The council has to confirm your account before you can register.");
  const e = getEvent(db, eventId, v.user.id);
  allow(!!e && e.status === "approved" && e.ends_at >= nowIST(), "This event is not open for registration.");
  if (!join) {
    // Otherwise a used pass could be thrown away and a new one taken.
    allow(!one(db, "select 1 from rsvps where event_id = ? and user_id = ? and checked_in_at is not null", eventId, v.user.id), "You are already checked in, so you stay on the list.");
    run(db, "delete from rsvps where event_id = ? and user_id = ?", eventId, v.user.id);
    moveQueue(db, eventId);
    return "You are no longer going.";
  }
  // Runs inside act's transaction, so two people can't take the last place.
  const offered = !!run(db, "delete from event_waits where event_id = ? and user_id = ? and offered_until > ?", eventId, v.user.id, nowIST()).changes;
  if (!e.mine && !offered && placesLeft(e) === 0) throw new UserError("All places are taken. Join the waiting list, and you get an alert when one is free.");
  run(db, "delete from event_waits where event_id = ? and user_id = ?", eventId, v.user.id);
  run(db, "insert or ignore into rsvps (event_id, user_id, code) values (?, ?, hex(randomblob(5)))", eventId, v.user.id);
  return "You're going!";
}

export function cancelEvent(db: DB, v: Viewer, eventId: number) {
  const e = getEvent(db, eventId, v.user.id);
  allow(!!e && canCancelEvent(v, e), "You cannot cancel this event.");
  run(db, "update events set status = 'cancelled' where id = ?", eventId);
  for (const r of all<{ user_id: number }>(db, "select user_id from rsvps where event_id = ?1 union select user_id from event_waits where event_id = ?1", eventId)) notify(db, r.user_id, `Cancelled: ${e.title}`, `/events/${eventId}`);
  run(db, "delete from event_waits where event_id = ?", eventId);
  audit(db, v.user.id, "Cancelled event", `event ${eventId}`, e.title);
  return "Event cancelled. Everyone who registered has been told.";
}

// People at an event

export type Guest = Person & { here: number };
/** Everyone who registered. Only for the organisers. */
export function attendees(db: DB, v: Viewer | null, e: Pick<Event, "id" | "club_id" | "wing">): Guest[] {
  allow(canSeeAttendees(v, e), "Only the organisers can see who is coming.");
  return all<Guest>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, r.checked_in_at is not null here
    from rsvps r join users u on u.id = r.user_id where r.event_id = ? order by u.name, u.id`, e.id);
}

/** Moves a time like "2027-02-26T17:30" by some hours. */
export const shift = (at: string, hours: number) => new Date(Date.parse(at + ":00Z") + hours * 3600000).toISOString().slice(0, 16);
/** People can be marked present from 2 hours before the start until 24 hours after the end. */
export function checkIn(e: Pick<Event, "status" | "starts_at" | "ends_at">, now = nowIST()) {
  const opens = shift(e.starts_at, -2), closes = shift(e.ends_at, 24);
  return { opens, closes, open: e.status === "approved" && now >= opens && now <= closes };
}
export function markHere(db: DB, v: Viewer, eventId: number, personId: number, here: boolean) {
  const e = getEvent(db, eventId, null);
  allow(!!e && canSeeAttendees(v, e), "Only the organisers can mark people present.");
  allow(checkIn(e).open, "People can be marked present only from 2 hours before the event until a day after it.");
  const { changes } = run(db, "update rsvps set checked_in_at = case when ?1 then coalesce(checked_in_at, datetime('now')) end, checked_by = case when ?1 then coalesce(checked_by, ?4) end where event_id = ?2 and user_id = ?3", here ? 1 : 0, eventId, personId, v.user.id);
  if (!changes) throw new UserError("This person is no longer on the list.");
  return here ? "Marked present." : "Mark removed.";
}

/** People going whom the viewer already knows: from an accepted private talk, or listed members of a club they share. Never anyone blocked, by either side. */
export function knownGoing(db: DB, v: Viewer | null, eventId: number): Pick<Person, "id" | "name">[] {
  if (!isVerified(v)) return [];
  return all(db, `select u.id, u.name from rsvps g join users u on u.id = g.user_id
    where g.event_id = ?1 and u.id != ?2 and u.verified = 1 and u.suspended = 0
      and not exists (select 1 from blocks b where (b.user_id = ?2 and b.blocked_id = u.id) or (b.user_id = u.id and b.blocked_id = ?2))
      and (exists (select 1 from talks t where t.status = 'accepted' and ((t.from_id = ?2 and t.to_id = u.id) or (t.from_id = u.id and t.to_id = ?2)))
        or (u.listed = 1 and exists (select 1 from roles r where r.user_id = u.id and r.club_id in (select value from json_each(?3)) and ${ACTIVE})))
    order by u.name, u.id`, eventId, v.user.id, JSON.stringify(v.roles.map(r => r.club_id)));
}

/** One alert on the day of each event this person is going to. There is no scheduler, so it runs when they open the app. */
export function remindToday(db: DB, v: Viewer | null) {
  if (!isVerified(v)) return;
  const today = todayIST();
  for (const e of all<Pick<Event, "id" | "title" | "starts_at" | "venue">>(db, `select e.id, e.title, e.starts_at, e.venue from events e join rsvps r on r.event_id = e.id and r.user_id = ?1
      where e.status = 'approved' and e.starts_at >= ?2 and e.starts_at < ?3 and e.ends_at > ?4
        and not exists (select 1 from notifications n where n.user_id = ?1 and n.link = '/events/' || e.id and n.text like 'Today: %')`, v.user.id, today, addDays(today, 1), nowIST()))
    notify(db, v.user.id, `Today: ${e.title}, ${clock(e.starts_at)}, ${e.venue}`, `/events/${e.id}`);
}

// Calendar file (RFC 5545)

const icsTime = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
const icsText = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n").replace(/\p{Cc}/gu, "");
/** A line holds at most 75 bytes. The rest goes on the next line after a space, never in the middle of a letter. */
function icsFold(line: string) {
  let out = "", size = 0;
  for (const ch of line) {
    const bytes = Buffer.byteLength(ch);
    if (size + bytes > 75) { out += "\r\n "; size = 1; }
    out += ch; size += bytes;
  }
  return out;
}
/** An event for a phone's calendar. The same id every time, so opening it again updates the entry instead of adding a second one. */
export function icsFile(e: Pick<Event, "title" | "about" | "venue" | "starts_at" | "ends_at" | "status"> & { id: number | string; edits?: number }, now = new Date()) {
  const cancelled = e.status === "cancelled";
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Student Connect//Events//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:event-${e.id}@student-connect`, `SEQUENCE:${(e.edits ?? 0) + (cancelled ? 1 : 0)}`, `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(new Date(e.starts_at + ":00+05:30"))}`, `DTEND:${icsTime(new Date(e.ends_at + ":00+05:30"))}`,
    `SUMMARY:${icsText(e.title)}`, `LOCATION:${icsText(e.venue)}`, `DESCRIPTION:${icsText(e.about)}`,
    `STATUS:${cancelled ? "CANCELLED" : e.status === "approved" ? "CONFIRMED" : "TENTATIVE"}`, "END:VEVENT", "END:VCALENDAR",
  ].map(line => icsFold(line) + "\r\n").join("");
}

