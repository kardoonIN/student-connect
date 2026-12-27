import { all, type DB, type Event } from "./db";
import { canSeeEvent, waitingChange } from "./events";
import { hallOf, halls, words, type Hall } from "./halls";
import { isPlaceholder } from "./format";
import type { Viewer } from "./permissions";

type Slot = Pick<Event, "venue" | "starts_at" | "ends_at" | "fest_id">;
/** `title` is empty when the other event is not public yet and this person may not know about it. `sure` means the council has approved it. */
export type Clash = Pick<Slot, "venue" | "starts_at" | "ends_at"> & { id: number; title: string; by: string; hall: boolean; sure: boolean };

/**
 * Whether two venues can be the same place. When the council's list knows both, it decides, so "LH 2" is "Lecture Hall 2".
 * Otherwise one name has to hold every word of the other: "Auditorium" meets "Main Auditorium, Sample College" but "Hall 1" never meets "Hall 2".
 */
export function sameHall(a: string, b: string, list: Hall[] = []) {
  if ([a, b].some(x => isPlaceholder(x.trim()) || /\bonline\b/i.test(x))) return false;
  const known = [hallOf(list, a), hallOf(list, b)];
  if (known[0] && known[1]) return known[0] === known[1];
  const [few, many] = [words(a), words(b)].sort((x, y) => x.size - y.size);
  return few.size > 0 && [...few].every(w => many.has(w));
}

/** Other events at the same time, those in the same hall first. Different halls of one fest are planned that way, so they are left out. */
export function clashes(db: DB, v: Viewer, slot: Slot, except = 0): Clash[] {
  const out: Clash[] = [], list = halls(db);
  for (const e of all<Event & { club: string | null }>(db, "select e.*, c.name club from events e left join clubs c on c.id = e.club_id where e.id != ? and (e.status = 'approved' or e.status = 'pending')", except)) {
    // An approved event holds its old time until the council answers, and asks for the new one.
    const versions: [Slot & { title: string }, boolean][] = [[e, e.status === "approved"]], change = waitingChange(e);
    if (change) versions.push([change, false]);
    const [worst] = versions.filter(([s]) => s.starts_at < slot.ends_at && s.ends_at > slot.starts_at).map(([s, sure]) => ({ s, sure, hall: sameHall(s.venue, slot.venue, list) }))
      .filter(c => c.hall || (c.sure && !(c.s.fest_id && c.s.fest_id === slot.fest_id))).sort((a, b) => +b.hall - +a.hall);
    if (!worst) continue;
    const { s, sure, hall } = worst, known = sure || canSeeEvent(v, { ...e, status: "pending" });
    out.push({ id: known ? e.id : 0, title: known ? s.title : "", by: known ? e.club ?? "Student council" : "", venue: known ? s.venue : slot.venue, starts_at: s.starts_at, ends_at: s.ends_at, hall, sure });
  }
  return out.sort((a, b) => +b.hall - +a.hall || a.starts_at.localeCompare(b.starts_at));
}
/** The approved events that already have this hall. Someone has to say that sharing it is fine. */
export const hallTaken = (db: DB, v: Viewer, slot: Slot, except = 0) => clashes(db, v, slot, except).filter(c => c.hall && c.sure);
