import type { ThingName } from "@/components/club";
import { comingBirthdays } from "./birthdays";
import { classItems } from "./class";
import type { DB } from "./db";
import { addDays, clock, inDays, nowIST, shortDate, todayIST } from "./format";
import { upcomingEvents } from "./home";
import { dishes, mealNow, messTimes, myStay, weekday, weekMenu } from "./hostel";
import { MEALS } from "./mess";
import { isVerified, type Viewer } from "./permissions";
import { myPlans } from "./plans";
import { liveMatches } from "./sports";

/** `on` is the day it belongs to. `at` is a time such as "17:30", or empty. */
export type TodayRow = { key: string; on: string; at: string; when: string; text: string; detail?: string; href: string; thing: ThingName; now?: boolean };

/**
 * What this person has today and in the coming week, soonest first: their class dates, events they said yes to,
 * their journeys and outings, their next meal, birthdays and a match being played.
 * Each part asks the area it belongs to, so the area's own rules decide what may be seen.
 */
export function myWeek(db: DB, v: Viewer): TodayRow[] {
  if (!isVerified(v)) return [];
  const today = todayIST(), now = nowIST(), last = addDays(today, 7), out: Omit<TodayRow, "when">[] = [];
  for (const e of upcomingEvents(db, v.user.id, 7)) if (e.mine)
    out.push({ key: `e${e.id}`, on: e.starts_at.slice(0, 10) < today ? today : e.starts_at.slice(0, 10), at: e.starts_at.slice(11, 16), text: e.title, detail: e.venue, href: `/events/${e.id}`, thing: "calendar", now: e.starts_at <= now });
  for (const i of classItems(db, v)) if (i.due_on >= today && i.due_on <= last)
    out.push({ key: `c${i.id}`, on: i.due_on, at: i.due_time ?? "", text: i.title, detail: i.kind, href: "/class", thing: "class" });
  for (const p of [...myPlans(db, v, "journey"), ...myPlans(db, v, "outing")]) if (p.mine !== "asked" && p.on_date <= last)
    out.push({ key: `p${p.id}`, on: p.on_date, at: p.at_time, text: p.title, detail: p.count > 1 ? `${p.count} going` : "Nobody else yet", href: `/${p.kind === "journey" ? "journeys" : "outings"}/${p.id}`, thing: p.kind === "journey" ? "train" : "ticket" });
  for (const b of comingBirthdays(db, v, 0, today)) out.push({ key: `b${b.id}`, on: today, at: "", text: `${b.name}'s birthday`, detail: b.wished ? "You sent a wish" : "Send a wish", href: "/birthdays", thing: "cake" });
  const stay = myStay(db, v);
  if (stay?.status === "in") {
    const times = messTimes(stay.hostel), { meal, state } = mealNow(times, now), items = weekMenu(db, v, stay.hostel.id)[weekday(today)][meal];
    if (items) out.push({ key: "meal", on: today, at: times[meal]?.[0] ?? "", text: `${MEALS[meal]}: ${dishes(items).slice(0, 3).join(", ")}`, detail: stay.hostel.name, href: `/hostel/${stay.hostel.slug}`, thing: "plate", now: state === "on" });
  }
  for (const m of liveMatches(db).slice(0, 1)) out.push({ key: "match", on: today, at: "", text: `${m.side_a} v ${m.side_b}`, detail: `${m.score_a || "0"} to ${m.score_b || "0"}, ${m.sport}`, href: "/sports", thing: "trophy", now: true });
  return out.sort((a, b) => Number(!!b.now) - Number(!!a.now) || a.on.localeCompare(b.on) || (a.at || "24").localeCompare(b.at || "24"))
    .map(r => ({ ...r, when: r.now ? "Now" : [r.on <= addDays(today, 1) ? inDays(r.on, today) : shortDate(r.on), r.at && clock(`${r.on}T${r.at}`)].filter(Boolean).join(", ") }));
}
