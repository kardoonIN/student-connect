import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { ACTIVE } from "./chat";
import { all, audit, notify, one, run, type DB, type Event, type Fest } from "./db";
import { checkIn, getEvent } from "./events";
import { festState } from "./fests";
import { clock, longDate, nowIST, todayIST, utcToIST, whoLine } from "./format";
import type { Person } from "./people";
import { canRunFest, canSeeAttendees, isVerified, type Viewer } from "./permissions";

/*
 * A pass is a random code that works once. Only the team of that event or fest can check it.
 * Reading a pass never uses it up: a team member sees the name, compares it with the college ID, and then lets the person in.
 */

type Input = FormData | Record<string, unknown>;
type EventAt = Pick<Event, "id" | "club_id" | "wing" | "fest_id">;
type FestAt = Pick<Fest, "id" | "wing">;

/** People an organiser can put at the door: the club's own members, and volunteers of the event's fest. Uses ?1 for the club and ?2 for the fest. */
const TEAM = `(exists (select 1 from roles r where r.user_id = u.id and r.club_id = ?1 and r.role in ('member','core','coordinator') and ${ACTIVE})
  or exists (select 1 from fest_helpers h where h.user_id = u.id and h.fest_id = ?2 and h.status = 'in'))`;

/** The fest's council team, and the volunteers it accepted for registration. */
export const checksFest = (db: DB, v: Viewer | null, f: FestAt): v is Viewer =>
  canRunFest(v, f) || (isVerified(v) && !!one(db, "select 1 from fest_helpers where fest_id = ? and user_id = ? and status = 'in' and area = 'registration'", f.id, v.user.id));
/** The organisers, the helpers they chose, and the team of the fest it belongs to. A helper who leaves the club or the fest loses this at once. */
export function checksEvent(db: DB, v: Viewer | null, e: EventAt): v is Viewer {
  if (!isVerified(v)) return false;
  if (canSeeAttendees(v, e)) return true;
  const fest = e.fest_id ? one<FestAt>(db, "select id, wing from fests where id = ?", e.fest_id) : undefined;
  return (!!fest && checksFest(db, v, fest)) || !!one(db, `select 1 from event_helpers x join users u on u.id = x.user_id where x.event_id = ?3 and u.id = ?4 and ${TEAM}`, e.club_id, e.fest_id, e.id, v.user.id);
}

// Helpers at the door

export const doorHelpers = (db: DB, e: EventAt) => all<Person>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from event_helpers x join users u on u.id = x.user_id
  where x.event_id = ?3 and u.suspended = 0 and ${TEAM} order by u.name, u.id`, e.club_id, e.fest_id, e.id);
/** People who can still be added. */
export const canHelpAtDoor = (db: DB, e: EventAt) => all<Person>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from users u
  where u.verified = 1 and u.suspended = 0 and ${TEAM} and not exists (select 1 from event_helpers x where x.event_id = ?3 and x.user_id = u.id)
    and not exists (select 1 from roles r where r.user_id = u.id and r.club_id = ?1 and r.role = 'coordinator' and ${ACTIVE}) order by u.name, u.id`, e.club_id, e.fest_id, e.id);

export function setHelper(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: z.coerce.number().int(), person: z.coerce.number("Choose someone from the team.").int().positive("Choose someone from the team."), on: z.enum(["1", "0"]) }), input), e = getEvent(db, d.id, null);
  allow(!!e && canSeeAttendees(v, e), "Only the organisers choose who checks passes.");
  if (d.on === "0") {
    if (!run(db, "delete from event_helpers where event_id = ? and user_id = ?", e.id, d.person).changes) throw new UserError("This person is no longer on the list.");
    audit(db, v.user.id, "Took off pass checker", `user ${d.person}`, e.title);
    return "Taken off. They can no longer check passes.";
  }
  const p = canHelpAtDoor(db, e).find(x => x.id === d.person);
  if (!p) throw new UserError("Choose someone from the club's members or the fest's volunteers.");
  run(db, "insert into event_helpers (event_id, user_id, added_by) values (?, ?, ?)", e.id, p.id, v.user.id);
  audit(db, v.user.id, "Added pass checker", `user ${p.id}`, e.title);
  notify(db, p.id, `You check passes at ${e.title} on ${longDate(e.starts_at)}.`, `/events/${e.id}/scan`);
  return `${p.name} can check passes for this event.`;
}

// My own passes

export type MyPass = { code: string; used: string | null };
export const eventPass = (db: DB, v: Viewer | null, eventId: number) => v ? one<MyPass>(db, "select code, checked_in_at used from rsvps where event_id = ? and user_id = ? and code is not null", eventId, v.user.id) : undefined;
export const festPass = (db: DB, v: Viewer | null, festId: number) => v ? one<MyPass>(db, "select code, checked_in_at used from fest_passes where fest_id = ? and user_id = ?", festId, v.user.id) : undefined;

/** Where the holder of this code sees their own pass. Null when it belongs to someone else, or to nobody. */
export function ownPass(db: DB, v: Viewer, text: string): string | null {
  const code = readCode(text), event = one<{ id: number }>(db, "select event_id id from rsvps where code = ? and user_id = ?", code, v.user.id);
  if (event) return `/events/${event.id}/pass`;
  const fest = one<{ slug: string }>(db, "select f.slug from fest_passes p join fests f on f.id = p.fest_id where p.code = ? and p.user_id = ?", code, v.user.id);
  return fest ? `/fests/${fest.slug}/pass` : null;
}

export const passesOpen = (f: Pick<Fest, "passes" | "starts_on" | "ends_on">) => !!f.passes && festState(f) !== "none";
export function takeFestPass(db: DB, v: Viewer, input: Input): string {
  allow(isVerified(v), "The council has to confirm your account before you can get a pass.");
  const f = one<Fest>(db, "select * from fests where id = ?", parse(z.object({ id: z.coerce.number().int() }), input).id);
  allow(!!f && passesOpen(f), "Passes for this fest are not open.");
  run(db, "insert or ignore into fest_passes (fest_id, user_id, code) values (?, ?, hex(randomblob(5)))", f.id, v.user.id);
  return "Your pass is ready!";
}
export function openFestPasses(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: z.coerce.number().int(), on: z.enum(["1", "0"]) }), input), f = one<Fest>(db, "select * from fests where id = ?", d.id), on = d.on === "1";
  allow(!!f && canRunFest(v, f), "Only the council team of this fest can do this.");
  allow(!on || festState(f) !== "none", "Add the dates of the fest first.");
  run(db, "update fests set passes = ? where id = ?", on ? 1 : 0, f.id);
  audit(db, v.user.id, on ? "Opened fest passes" : "Closed fest passes", `fest ${f.id}`, f.name);
  return on ? "Passes are open. Students can take one on the fest's page." : "Closed. Nobody can take a new pass. The ones already taken still work.";
}
export function festPassCount(db: DB, v: Viewer | null, f: FestAt) {
  allow(checksFest(db, v, f), "Only the team of this fest can see this.");
  return one<{ taken: number; used: number }>(db, "select count(*) taken, count(checked_in_at) used from fest_passes where fest_id = ?", f.id)!;
}

// At the door

/** `at` is where the team member stands, such as "event:12". Empty when they opened the pass with their phone's own camera. */
export type Found = { code: string; person: number; name: string; who: string; title: string; state: "ready" | "used" | "closed"; note: string; canReopen: boolean };
const NOT_YOURS = "This is not a pass you can check. Only the team of its event or fest can.";
type Row = Person & { ok: number; event_id: number | null; fest_id: number | null; used: string | null; checker: string | null };

/** The code from a scanned link, or typed by hand with spaces or dashes. Null when it can't be a pass. */
export function readCode(text: string): string | null {
  const code = text.toUpperCase().split("/PASS/").pop()!.replace(/[\s-]/g, "");
  return /^[0-9A-F]{10}$/.test(code) ? code : null;
}

export function lookUp(db: DB, v: Viewer, text: string, at = ""): Found {
  const code = readCode(text);
  if (!code) throw new UserError("This is not an Student Connect pass.");
  const cols = "u.id, u.name, u.kind, u.year, u.branch, u.passout_year, u.verified and not u.suspended ok, p.checked_in_at used, c.name checker";
  const p = one<Row>(db, `select ${cols}, p.event_id, null fest_id from rsvps p join users u on u.id = p.user_id left join users c on c.id = p.checked_by where p.code = ?1
    union all select ${cols}, null, p.fest_id from fest_passes p join users u on u.id = p.user_id left join users c on c.id = p.checked_by where p.code = ?1`, code);
  const e = p?.event_id ? getEvent(db, p.event_id, null) : undefined, f = p?.fest_id ? one<Fest>(db, "select * from fests where id = ?", p.fest_id) : undefined;
  // One answer for a wrong code and for someone else's event, so nobody can learn which codes are real.
  if (!p || !(e ? checksEvent(db, v, e) : f && checksFest(db, v, f))) throw new UserError(NOT_YOURS);
  const title = (e?.title ?? f?.name)!;
  if (at && at !== (e ? `event:${e.id}` : `fest:${f!.id}`)) throw new UserError(`This pass is for ${title}, not for this door.`);
  const base = { code, person: p.id, name: p.name, who: whoLine(p), title, canReopen: !!p.used && (e ? canSeeAttendees(v, e) : canRunFest(v, f!)) };
  if (p.used) {
    const t = utcToIST(p.used);
    return { ...base, state: "used", note: `Already used${t.slice(0, 10) === todayIST() ? " today" : ` on ${longDate(t)}`} at ${clock(t)}${p.checker ? `, checked by ${p.checker}` : ""}.` };
  }
  return { ...base, canReopen: false, ...(!p.ok ? { state: "closed", note: "This account is not active, so the pass does not work." } as const : e ? eventDoor(e) : festDoor(f!)) };
}
const READY = { state: "ready", note: "" } as const, closed = (note: string) => ({ state: "closed", note }) as const;
function eventDoor(e: Event) {
  const { open, opens } = checkIn(e);
  return open ? READY : closed(e.status !== "approved" ? "This event is not running." : nowIST() < opens ? `Checking starts on ${longDate(opens)} at ${clock(opens)}.` : "This event is over.");
}
const festDoor = (f: Fest) => { const s = festState(f); return s === "on" ? READY : closed(s === "coming" ? `The fest starts on ${longDate(f.starts_on!)}.` : "This fest is not on now."); };

/** Uses the pass. When two people check it at the same moment, only one of them succeeds. */
export function letIn(db: DB, v: Viewer, text: string, at = ""): string {
  const p = lookUp(db, v, text, at);
  if (p.state !== "ready") throw new UserError(p.note);
  const used = (table: string) => run(db, `update ${table} set checked_in_at = datetime('now'), checked_by = ? where code = ? and checked_in_at is null`, v.user.id, p.code).changes;
  if (!used("rsvps") && !used("fest_passes")) throw new UserError("Someone else has just checked this pass.");
  return `${p.name} is in.`;
}
/** For a mistake at the door. Only the organisers, because it lets one pass work a second time. */
export function reopenPass(db: DB, v: Viewer, text: string): string {
  const p = lookUp(db, v, text);
  allow(p.canReopen, "Only the organisers can make a used pass work again.");
  for (const table of ["rsvps", "fest_passes"]) run(db, `update ${table} set checked_in_at = null, checked_by = null where code = ?`, p.code);
  audit(db, v.user.id, "Made pass work again", `user ${p.person}`, p.title);
  return `${p.name}'s pass works again.`;
}
