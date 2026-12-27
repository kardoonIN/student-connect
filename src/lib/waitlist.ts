import { allow, UserError } from "./act";
import { all, notify, one, run, type DB, type Event } from "./db";
import { getEvent, placesLeft, shift } from "./events";
import { clock, longDate, nowIST, todayIST } from "./format";
import { isVerified, type Viewer } from "./permissions";

/*
 * The queue of a full event. The person who has waited longest is offered the place, and it is held for them for some hours.
 * Someone who does not answer goes out of the queue, and the next person is asked. Times are IST, as in events.
 */

const HOURS = 12;
export type Wait = { offered_until: string | null; ahead: number };
/** SQL: places of event `e` that are being held for someone in the queue. */
export const HELD = "(select count(*) from event_waits w where w.event_id = e.id and w.offered_until > strftime('%Y-%m-%dT%H:%M', 'now', '+330 minutes'))";

export const myWait = (db: DB, v: Viewer | null, eventId: number) => v ? one<Wait>(db, `select w.offered_until, (select count(*) from event_waits x where x.event_id = w.event_id and x.offered_until is null and x.id < w.id) ahead
  from event_waits w where w.event_id = ? and w.user_id = ? and (w.offered_until is null or w.offered_until > ?)`, eventId, v.user.id, nowIST()) : undefined;
export const waitingCount = (db: DB, eventId: number) => one<{ n: number }>(db, "select count(*) n from event_waits where event_id = ?", eventId)!.n;
/** Places that are held for this person right now. */
export const myOffers = (db: DB, userId: number) => all<{ id: number; title: string; offered_until: string }>(db,
  "select e.id, e.title, w.offered_until from event_waits w join events e on e.id = w.event_id where w.user_id = ? and w.offered_until > ? and e.status = 'approved' order by w.offered_until", userId, nowIST());
/** "8:40 pm today" or "8:40 am on 27 February 2027" */
export const until = (at: string) => `${clock(at)} ${at.slice(0, 10) === todayIST() ? "today" : `on ${longDate(at)}`}`;

/** Offers every free place to the people who have waited longest. Runs inside a transaction, so one place is never offered twice. */
export function moveQueue(db: DB, eventId: number) {
  const e = getEvent(db, eventId, null), now = nowIST(), link = `/events/${eventId}`;
  if (!e || e.status !== "approved" || e.starts_at <= now) return;
  for (const w of all<{ id: number; user_id: number }>(db, "select id, user_id from event_waits where event_id = ? and offered_until <= ?", eventId, now)) {
    run(db, "delete from event_waits where id = ?", w.id);
    notify(db, w.user_id, `Your place at ${e.title} went to the next person. You can join the waiting list again.`, link);
  }
  const latest = shift(now, HOURS), stop = latest < e.starts_at ? latest : e.starts_at;
  let free = placesLeft(getEvent(db, eventId, null)!) ?? Infinity;
  for (const w of all<{ id: number; user_id: number }>(db, `select w.id, w.user_id from event_waits w join users u on u.id = w.user_id
      where w.event_id = ? and w.offered_until is null and u.verified = 1 and u.suspended = 0 order by w.id`, eventId)) {
    if (free-- <= 0) break;
    run(db, "update event_waits set offered_until = ? where id = ?", stop, w.id);
    notify(db, w.user_id, `A place is free at ${e.title}. It is yours until ${until(stop)}.`, link);
  }
}

export function joinQueue(db: DB, v: Viewer, eventId: number): string {
  allow(isVerified(v), "The council has to confirm your account before you can register.");
  const e = getEvent(db, eventId, v.user.id);
  allow(!!e && e.status === "approved" && e.starts_at > nowIST(), "This event is not open for registration.");
  if (e.mine) throw new UserError("You are already going.");
  if (myWait(db, v, eventId)) throw new UserError("You are already on the waiting list.");
  if (placesLeft(e) !== 0) throw new UserError("There is a free place. Press “I'm going”.");
  run(db, "delete from event_waits where event_id = ? and user_id = ?", eventId, v.user.id);
  run(db, "insert into event_waits (event_id, user_id) values (?, ?)", eventId, v.user.id);
  return "You are on the waiting list. You get an alert when a place is free.";
}
export function leaveQueue(db: DB, v: Viewer, eventId: number): string {
  if (!run(db, "delete from event_waits where event_id = ? and user_id = ?", eventId, v.user.id).changes) throw new UserError("You are not on the waiting list.");
  moveQueue(db, eventId);
  return "You are off the waiting list.";
}
/** The event ends or changes its time: nobody holds a place past its start. */
export const capOffers = (db: DB, e: Pick<Event, "id" | "starts_at">) => run(db, "update event_waits set offered_until = min(offered_until, ?) where event_id = ? and offered_until is not null", e.starts_at, e.id);
