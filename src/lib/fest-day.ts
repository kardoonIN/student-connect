import { z } from "zod";
import { allow, parse } from "./act";
import { all, audit, notify, run, type DB, type Fest } from "./db";
import { festOf, festState } from "./fests";
import { addDays, nowIST, plural, todayIST, utcToIST } from "./format";
import type { Viewer } from "./permissions";
import { festMatches, isLate } from "./sports";

/*
 * What is on now, where, and what comes next. Events and matches of a fest in one list.
 * A match has no end time, so it is on from the moment someone starts it until they finish it.
 */

export type Slot = { key: string; href: string; title: string; at: string; end: string | null; venue: string; detail: string; state: "done" | "now" | "later"; mine: boolean; palette: string | null; texture: string | null };

const minutes = (from: string, to: string) => Math.round((Date.parse(to + ":00Z") - Date.parse(from + ":00Z")) / 60000);
/** "25 minutes", "1 hour", "2 hours 10 minutes" */
export function span(from: string, to: string) {
  const n = Math.max(minutes(from, to), 1), h = Math.floor(n / 60), m = n % 60;
  return [h && plural(h, "hour"), m && plural(m, "minute")].filter(Boolean).join(" ");
}
/** How much of it is over, from 0 to 1. */
export const share = (s: Pick<Slot, "at" | "end">, now: string) => !s.end ? 0 : Math.min(Math.max(minutes(s.at, now) / Math.max(minutes(s.at, s.end), 1), 0), 1);

/** The whole programme in order of time. Only what the council approved, and matches that were not cancelled. */
export function programme(db: DB, viewerId: number | null, fest: Pick<Fest, "id">, now = nowIST()): Slot[] {
  type E = { id: number; title: string; starts_at: string; ends_at: string; venue: string; kind: string; club: string | null; palette: string | null; texture: string | null; mine: number };
  const events = all<E>(db, `select e.id, e.title, e.starts_at, e.ends_at, e.venue, e.kind, c.name club, c.palette, c.texture, exists(select 1 from rsvps r where r.event_id = e.id and r.user_id = ?) mine
    from events e left join clubs c on c.id = e.club_id where e.fest_id = ? and e.status = 'approved' and e.starts_at >= ?`, viewerId, fest.id, addDays(now.slice(0, 10), -60));
  return [
    ...events.map((e): Slot => ({ key: `e${e.id}`, href: `/events/${e.id}`, title: e.title, at: e.starts_at, end: e.ends_at, venue: e.venue, detail: e.club ?? e.kind,
      state: e.ends_at <= now ? "done" : e.starts_at <= now ? "now" : "later", mine: !!e.mine, palette: e.palette, texture: e.texture })),
    ...festMatches(db, fest.id).map((m): Slot => ({ key: `m${m.id}`, href: `/sports/${m.id}`, title: `${m.side_a} v ${m.side_b}`, at: m.starts_at, end: null, venue: m.venue,
      detail: m.status === "planned" ? `${m.sport}${m.stage && `, ${m.stage}`}${isLate(m) ? ". Not started yet" : ""}` : `${m.sport}, ${m.score_a || "0"} to ${m.score_b || "0"}`,
      state: m.status === "done" ? "done" : m.status === "live" ? "now" : "later", mine: false, palette: null, texture: null })),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key));
}

/** The next things on the same day, or on the next day that has any. A match that is late stays in the programme, not here. */
export function nextUp(slots: Slot[], now: string, max = 3): Slot[] {
  const ahead = slots.filter(s => s.state === "later" && s.at > now);
  return ahead.filter(s => s.at.slice(0, 10) === ahead[0].at.slice(0, 10)).slice(0, max);
}

/** The days that have something, and the one to open first: the day asked for, else today, else the next one, else the last. */
export function days(slots: Slot[], asked: unknown, today = todayIST()) {
  const list = [...new Set(slots.map(s => s.at.slice(0, 10)))];
  return { list, open: list.find(d => d === asked) ?? list.find(d => d >= today) ?? list.at(-1) };
}

// One short message from the fest's team, such as a changed venue. It is only for the day it was written.

export const alertOf = (f: Pick<Fest, "alert" | "alert_at" | "starts_on" | "ends_on">, today = todayIST()) =>
  f.alert && f.alert_at && festState(f, today) !== "none" && utcToIST(f.alert_at).slice(0, 10) === today ? f.alert : null;

export function setAlert(db: DB, v: Viewer, input: FormData | Record<string, unknown>): string {
  const d = parse(z.object({ id: z.coerce.number().int(), text: z.string().trim().max(160, "Keep it under 160 characters.").default("") }), input), f = festOf(db, v, d.id);
  if (!d.text) {
    run(db, "update fests set alert = '', alert_at = null where id = ?", f.id);
    audit(db, v.user.id, "Took down fest message", `fest ${f.id}`, f.name);
    return "Message taken down.";
  }
  allow(festState(f) !== "none", "Add the dates of the fest first.");
  run(db, "update fests set alert = ?, alert_at = datetime('now') where id = ?", d.text, f.id);
  audit(db, v.user.id, "Sent fest message", `fest ${f.id}`, `${f.name}: ${d.text}`);
  const to = all<{ id: number }>(db, `select u.id from users u where u.suspended = 0 and u.id != ?2 and (exists (select 1 from fest_passes p where p.fest_id = ?1 and p.user_id = u.id)
    or exists (select 1 from fest_helpers h where h.fest_id = ?1 and h.user_id = u.id and h.status = 'in')
    or exists (select 1 from rsvps r join events e on e.id = r.event_id where e.fest_id = ?1 and e.status = 'approved' and e.ends_at >= ?3 and r.user_id = u.id))`, f.id, v.user.id, nowIST());
  for (const p of to) notify(db, p.id, `${f.name}: ${d.text}`, `/fests/${f.slug}`);
  return to.length ? `Sent to ${plural(to.length, "person", "people")}. It stays on the fest page today.` : "It stays on the fest page today.";
}

/** Fests that are on today, for Home. */
export const festsToday = (db: DB, viewerId: number | null, now = nowIST()) => all<Fest>(db, "select * from fests where starts_on <= ?1 and coalesce(ends_on, starts_on) >= ?1 order by id", now.slice(0, 10))
  .map(fest => { const slots = programme(db, viewerId, fest, now); return { fest, alert: alertOf(fest, now.slice(0, 10)), now: slots.filter(s => s.state === "now"), next: nextUp(slots, now, 1)[0] as Slot | undefined }; });
