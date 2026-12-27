import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { FESTS } from "../college/campus";
import { ACTIVE } from "./chat";
import { all, audit, notify, one, run, type DB, type Fest } from "./db";
import { addDays, dateSpan, todayIST } from "./format";
import type { Person } from "./people";
import { canRunFest, isVerified, type Viewer } from "./permissions";

export const AREAS = {
  stage: "Stage", hospitality: "Hospitality", publicity: "Publicity", technical: "Technical", sponsorship: "Sponsorship", photography: "Photography", registration: "Registration", other: "Anything",
} as const;
type Input = FormData | Record<string, unknown>;
const Id = z.coerce.number().int();

/** "on" and "coming" need dates that the council has set. Everything else waits for them. */
export const festState = (f: Pick<Fest, "starts_on" | "ends_on">, today = todayIST()) =>
  !f.starts_on || (f.ends_on ?? f.starts_on) < today ? "none" : f.starts_on <= today ? "on" : "coming";
/** "19 February 2027 to 21 February 2027", or null when nothing is announced. */
export const festDates = (f: Pick<Fest, "starts_on" | "ends_on">) =>
  festState(f) === "none" ? null : dateSpan(f.starts_on!, f.ends_on ?? f.starts_on!);

/** Fests with dates first, soonest on top. */
export const allFests = (db: DB) => all<Fest>(db, "select * from fests order by coalesce(ends_on, starts_on, '') < ?, starts_on, id", todayIST());
export const festBySlug = (db: DB, slug: string) => one<Fest>(db, "select * from fests where slug = ?", slug);
/** What happened at past ones, as found on websites. The fest's team has not checked it. */
export const pastActivities = (slug: string) => (FESTS as { slug: string; events?: string[] }[]).find(f => f.slug === slug)?.events ?? [];
/** Fests an event or a match can belong to. */
export const festNames = (db: DB) => all<Pick<Fest, "id" | "slug" | "name">>(db, "select id, slug, name from fests order by name");

export function festOf(db: DB, v: Viewer, id: number) {
  const f = one<Fest>(db, "select * from fests where id = ?", id);
  allow(!!f && canRunFest(v, f), "Only the council team of this fest can do this.");
  return f;
}

const link = (test: RegExp, message: string) => z.string().trim().max(200, "This link is too long.").refine(s => !s || (test.test(s) && URL.canParse(s)), message).default("");
const Details = z.object({
  id: Id,
  tagline: z.string().trim().max(80, "Keep the line under 80 characters.").default(""),
  about: z.string().trim().max(2000, "Keep it under 2000 characters.").default(""),
  starts_on: z.union([z.literal(""), z.iso.date()], "Choose the first day."), ends_on: z.union([z.literal(""), z.iso.date()], "Choose the last day."),
  website: link(/^https:\/\//i, "Use a full website link that starts with https://"),
  instagram: link(/^https:\/\/(www\.)?instagram\.com\//i, "Use a full Instagram link, like https://www.instagram.com/yourfest"),
});
export function editFest(db: DB, v: Viewer, input: Input): string {
  const d = parse(Details, input), f = festOf(db, v, d.id), from = d.starts_on || null, to = d.ends_on || from;
  allow(!!from || !d.ends_on, "Choose the first day too.");
  if (from && to) {
    allow(to >= from, "The last day can't be before the first day.");
    allow(from <= addDays(todayIST(), 500) && to <= addDays(from, 30), "Check the dates. A fest can last up to 30 days.");
  }
  // Once the team changes the text it is their own, and no longer what we found on a website.
  const source = d.tagline === f.tagline && d.about === f.about ? f.source : "";
  run(db, "update fests set tagline = ?, about = ?, starts_on = ?, ends_on = ?, website = ?, instagram = ?, source = ? where id = ?", d.tagline, d.about, from, to, d.website, d.instagram, source, f.id);
  const dates = festDates({ starts_on: from, ends_on: to });
  audit(db, v.user.id, "Edited fest", `fest ${f.id}`, `${f.name}${dates ? `, ${dates}` : ""}`);
  if (dates && (from !== f.starts_on || to !== f.ends_on)) for (const h of all<{ user_id: number }>(db, "select user_id from fest_helpers where fest_id = ? and status = 'in' and user_id != ?", f.id, v.user.id))
    notify(db, h.user_id, `${f.name} is on ${dates}.`, `/fests/${f.slug}`);
  return "Fest page saved.";
}

// Volunteers. Names are for the fest's team only.

export type Help = { area: keyof typeof AREAS; note: string; status: "asked" | "in" | "declined" };
export const myHelp = (db: DB, v: Viewer | null, festId: number) => v ? one<Help>(db, "select area, note, status from fest_helpers where fest_id = ? and user_id = ?", festId, v.user.id) : undefined;
export type Helper = Person & Help;
export function helpers(db: DB, v: Viewer | null, fest: Pick<Fest, "id" | "wing">): Helper[] {
  allow(canRunFest(v, fest), "Only the council team of this fest can see who offered help.");
  return all<Helper>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, h.area, h.note, h.status from fest_helpers h join users u on u.id = h.user_id
    where h.fest_id = ? and h.status != 'declined' and u.verified = 1 and u.suspended = 0 order by h.status = 'in', h.area, u.name, u.id`, fest.id);
}
export function offerHelp(db: DB, v: Viewer, input: Input): string {
  allow(isVerified(v) && v.user.kind === "student", "Students with a confirmed account can offer to help.");
  const d = parse(z.object({ id: Id, area: z.enum(Object.keys(AREAS) as (keyof typeof AREAS)[], "Choose what you want to help with."), note: z.string().trim().max(300, "Keep it under 300 characters.").default("") }), input);
  const f = one<Fest>(db, "select * from fests where id = ?", d.id), was = myHelp(db, v, d.id);
  if (!f) throw new UserError("This fest does not exist.");
  allow(!canRunFest(v, f), "You are already in the team of this fest.");
  if (was) throw new UserError(was.status === "declined" ? "The team has already answered you for this fest." : "You have already offered to help.");
  run(db, "insert into fest_helpers (fest_id, user_id, area, note) values (?,?,?,?)", f.id, v.user.id, d.area, d.note);
  // One unread alert is enough, however many people offer.
  const text = `Students offer to help with ${f.name}.`;
  for (const t of all<{ user_id: number }>(db, `select distinct r.user_id from roles r where r.role in ('general_secretary','joint_secretary') and (r.wing is null or r.wing = ?1) and ${ACTIVE}
      and not exists (select 1 from notifications n where n.user_id = r.user_id and n.text = ?2 and n.read = 0)`, f.wing, text)) notify(db, t.user_id, text, `/fests/${f.slug}/team`);
  return "Offer sent. The team will answer you here.";
}
/** Also for someone who is already accepted. A refusal stays, so it can't be asked away. */
export function takeBackHelp(db: DB, v: Viewer, input: Input): string {
  const { changes } = run(db, "delete from fest_helpers where fest_id = ? and user_id = ? and status != 'declined'", parse(z.object({ id: Id }), input).id, v.user.id);
  if (!changes) throw new UserError("You have no offer here to take back.");
  return "Offer taken back.";
}
export function answerHelp(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, person: Id, answer: z.enum(["yes", "no"]) }), input), f = festOf(db, v, d.id);
  const h = helpers(db, v, f).find(x => x.id === d.person);
  if (!h) throw new UserError("This person is no longer on the list.");
  if (d.answer === "yes" && h.status === "in") throw new UserError(`${h.name} is already in.`);
  run(db, "update fest_helpers set status = ? where fest_id = ? and user_id = ?", d.answer === "yes" ? "in" : "declined", f.id, h.id);
  audit(db, v.user.id, d.answer === "yes" ? "Accepted fest volunteer" : "Declined fest volunteer", `user ${h.id}`, `${f.name}, ${AREAS[h.area]}`);
  notify(db, h.id, d.answer === "yes" ? `You are a volunteer for ${f.name}: ${AREAS[h.area]}.` : `The ${f.name} team does not need more volunteers for your area this time.`, `/fests/${f.slug}`);
  return d.answer === "yes" ? `${h.name} is in.` : `${h.name} has been told.`;
}
