import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { HOSTELS } from "../college/campus";
import { COLLEGE } from "../college/college";
import { ACTIVE } from "./chat";
import { all, audit, notify, one, run, type DB, type Hostel, type HostelIssue, type HostelMember } from "./db";
import { addDays, clock, longDate, nowIST, todayIST } from "./format";
import { DAYS, MEAL_IDS, MEALS, type Meal, type Times } from "./mess";
import type { Person } from "./people";
import { isCouncil, isVerified, livesIn, runsHostel, runsMess, type Viewer } from "./permissions";

export { DAYS, MEAL_IDS, MEALS, type Meal, type Times };
export const ISSUE_KINDS = ["Water", "Electricity", "Internet", "Cleaning", "Mess", "Other"] as const;
export const ISSUE_STATUS = { open: "Open", working: "Being fixed", done: "Done" } as const;
export const FEEDBACK_FORM = COLLEGE.hostelFeedback;
export const COMPLAINTS = COLLEGE.complaints;
const MAX_OPEN = 5;

type Input = FormData | Record<string, unknown>;
const Id = z.coerce.number().int();

/** 0 is Monday, as in mess_menu. */
export const weekday = (day: string) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
/** A stay is confirmed till 30 June, the end of the academic year. From June on, till the next one. */
export const yearEnd = (today = todayIST()) => `${Number(today.slice(0, 4)) + (today.slice(5) < "06-01" ? 0 : 1)}-06-30`;

// The hostels themselves are public. Who lives in them is not.

export const allHostels = (db: DB) => all<Pick<Hostel, "id" | "slug" | "name" | "for_whom">>(db, "select id, slug, name, for_whom from hostels order by for_whom = 'unknown', for_whom, name");
export const hostelBySlug = (db: DB, slug: string) => one<Hostel>(db, "select * from hostels where slug = ?", slug);
/** What the college website lists for a hostel, or nothing. The hostel has not checked it. */
export const hasCommittee = (slug: string) => !!HOSTELS.find(h => h.id === slug)?.committee;
export const facilities = (slug: string) => (HOSTELS as { id: string; facilities?: string }[]).find(h => h.id === slug)?.facilities ?? "";
const secretaries = (db: DB, hostelId: number) => all<{ user_id: number }>(db,
  `select distinct r.user_id from roles r join users u on u.id = r.user_id where r.role = 'mess_secretary' and r.hostel_id = ? and u.verified = 1 and u.suspended = 0 and ${ACTIVE}`, hostelId).map(r => r.user_id);
export const hasSecretary = (db: DB, hostelId: number) => secretaries(db, hostelId).length > 0;
const holdsPost = (v: Viewer, hostelId: number) => v.roles.some(r => r.role === "mess_secretary" && r.hostel_id === hostelId);

/** The hostels this person looks after, their own post first. The platform admin can open all of them. */
export const hostelsFor = (db: DB, v: Viewer, may: typeof runsHostel) => allHostels(db).filter(h => may(v, h.id))
  .sort((a, b) => Number(v.roles.some(r => r.hostel_id === b.id)) - Number(v.roles.some(r => r.hostel_id === a.id)));

// Living there

export type Stay = { hostel: Hostel; status: "asked" | "in" | "declined" | "ended"; until: string | null };
/** Where this person lives, asked to join, or lived until their confirmation ran out. Only ever about oneself. */
export function myStay(db: DB, v: Viewer): Stay | null {
  const m = one<HostelMember>(db, "select * from hostel_members where user_id = ?", v.user.id);
  if (!m || m.status === "left") return null;
  return { hostel: one<Hostel>(db, "select * from hostels where id = ?", m.hostel_id)!, status: m.status === "in" && v.hostel !== m.hostel_id ? "ended" : m.status, until: m.until };
}

export function askToStay(db: DB, v: Viewer, input: Input): string {
  allow(isVerified(v), "The council has to confirm your account before you can join a hostel.");
  allow(v.user.kind === "student", "Hostels here are for current students.");
  const h = one<Hostel>(db, "select * from hostels where id = ?", parse(z.object({ id: Id }), input).id);
  if (!h) throw new UserError("Choose a hostel from the list.");
  const now = myStay(db, v);
  if (now?.status === "in") throw new UserError(now.hostel.id === h.id ? "You are already in this hostel." : `You are in ${now.hostel.name}. Leave it first.`);
  if (now?.status === "asked" && now.hostel.id === h.id) throw new UserError("You have already asked. Your mess secretary will answer.");
  // The council checked this person when it gave them the post, and nobody else could confirm them.
  const own = holdsPost(v, h.id);
  run(db, `insert into hostel_members (user_id, hostel_id, status, until) values (?1, ?2, ?3, ?4)
    on conflict (user_id) do update set hostel_id = ?2, status = ?3, until = ?4, decided_by = null, created_at = datetime('now')`, v.user.id, h.id, own ? "in" : "asked", own ? yearEnd() : null);
  if (own) { audit(db, v.user.id, "Secretary joined own hostel", `hostel ${h.id}`, h.name); return `You are in ${h.name}.`; }
  const text = `${v.user.name} asks to join ${h.name}.`;
  for (const s of secretaries(db, h.id)) if (!one(db, "select 1 from notifications where user_id = ? and text = ? and read = 0", s, text)) notify(db, s, text, `/hostel/desk?h=${h.slug}`);
  return `Request sent to ${h.name}.`;
}

/** Leaves the hostel, or takes back a request. Nothing about the stay is kept. */
export function leaveHostel(db: DB, v: Viewer): string {
  const now = myStay(db, v);
  run(db, "delete from hostel_members where user_id = ?", v.user.id);
  if (!now) throw new UserError("You are not in a hostel here.");
  return now.status === "in" ? `You left ${now.hostel.name}.` : "Request taken back.";
}

export type Resident = Person & { until: string | null; at: string };
// The secretary's own duty, so people who blocked each other still show here.
const people = (db: DB, hostelId: number, status: string) => all<Resident>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, m.until, m.created_at at
  from hostel_members m join users u on u.id = m.user_id where m.hostel_id = ? and ${status} and u.verified = 1 and u.suspended = 0 order by u.name, u.id`, hostelId);
const LIVING = "m.status = 'in' and (m.until is null or m.until >= date('now'))";
export function waitingToJoin(db: DB, v: Viewer | null, hostelId: number) {
  allow(runsHostel(v, hostelId), "Only this hostel's secretary can see who asks to join.");
  return people(db, hostelId, "m.status = 'asked'");
}
export function residents(db: DB, v: Viewer | null, hostelId: number) {
  allow(runsHostel(v, hostelId), "Only this hostel's secretary can see who lives here.");
  return people(db, hostelId, LIVING);
}

const NOT_YOURS = "Only this hostel's secretary can do this.";
/** The stay of a person, if the viewer runs that hostel. The refusal is the same whether or not the person lives there. */
function stayOf(db: DB, v: Viewer, person: number) {
  const m = one<HostelMember & { name: string; hostel: string }>(db, "select m.*, u.name, h.name hostel from hostel_members m join users u on u.id = m.user_id join hostels h on h.id = m.hostel_id where m.user_id = ?", person);
  allow(!!m && runsHostel(v, m.hostel_id), NOT_YOURS);
  allow(m.user_id !== v.user.id, "Someone else has to decide about your own stay.");
  return m;
}
// Audit rows name the hostel and not the person, because other General Secretaries read them.
export function decideStay(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ person: Id, answer: z.enum(["yes", "no"]), until: z.iso.date("Choose till when they stay.").default(yearEnd()) }), input), m = stayOf(db, v, d.person);
  if (m.status !== "asked") throw new UserError("This request is no longer waiting.");
  if (d.answer === "no") {
    run(db, "update hostel_members set status = 'declined', until = null, decided_by = ? where user_id = ?", v.user.id, m.user_id);
    audit(db, v.user.id, "Refused hostel request", `hostel ${m.hostel_id}`, m.hostel);
    notify(db, m.user_id, `${m.hostel} did not confirm that you live there. If you do, meet the secretary with your hostel ID.`, "/hostel");
    return `Request from ${m.name} refused.`;
  }
  allow(d.until >= todayIST(), "The last day can't be in the past.");
  allow(d.until <= addDays(todayIST(), 400), "Choose a last day within the next 13 months.");
  run(db, "update hostel_members set status = 'in', until = ?, decided_by = ? where user_id = ?", d.until, v.user.id, m.user_id);
  audit(db, v.user.id, "Confirmed hostel resident", `hostel ${m.hostel_id}`, `${m.hostel}, till ${longDate(d.until)}`);
  notify(db, m.user_id, `Welcome to ${m.hostel}. The mess menu, notices and chat are open to you till ${longDate(d.until)}.`, "/hostel");
  return `${m.name} is in ${m.hostel}.`;
}
export function removeResident(db: DB, v: Viewer, input: Input): string {
  const m = stayOf(db, v, parse(z.object({ person: Id }), input).person);
  if (m.status !== "in") throw new UserError("This person is not in your hostel.");
  run(db, "update hostel_members set status = 'declined', until = null, decided_by = ? where user_id = ?", v.user.id, m.user_id);
  audit(db, v.user.id, "Removed hostel resident", `hostel ${m.hostel_id}`, m.hostel);
  notify(db, m.user_id, `The secretary of ${m.hostel} ended your stay there on Student Connect.`, "/hostel");
  return `${m.name} is no longer in ${m.hostel}.`;
}

/** For the council: numbers, never names. */
export function hostelNumbers(db: DB, v: Viewer | null) {
  allow(isCouncil(v), "Only the council can see these numbers.");
  return all<{ id: number; name: string; living: number; waiting: number }>(db, `select h.id, h.name,
      (select count(*) from hostel_members m join users u on u.id = m.user_id where m.hostel_id = h.id and u.suspended = 0 and ${LIVING}) living,
      (select count(*) from hostel_members m join users u on u.id = m.user_id where m.hostel_id = h.id and u.suspended = 0 and m.status = 'asked') waiting
    from hostels h order by h.name`).map(h => ({ ...h, secretary: hasSecretary(db, h.id) }));
}

export function saveFacts(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, about: z.string().trim().max(800, "Keep it under 800 characters."), rules: z.string().trim().max(1500, "Keep the rules under 1500 characters.") }), input);
  allow(runsHostel(v, d.id), NOT_YOURS);
  run(db, "update hostels set about = ?, rules = ? where id = ?", d.about, d.rules, d.id);
  audit(db, v.user.id, "Edited hostel page", `hostel ${d.id}`);
  return "Hostel page saved.";
}

// Mess

export const messTimes = (h: Pick<Hostel, "mess_times">): Times => JSON.parse(h.mess_times || "{}");
export const timeText = (t?: [string, string]) => (t ? `${clock("0000-00-00T" + t[0])} to ${clock("0000-00-00T" + t[1])}` : "");
/** Which meal to show first when the hostel has not written its times. Never shown as a time. */
const ENDS: Record<Meal, string> = { breakfast: "11:00", lunch: "15:30", snacks: "18:30", dinner: "24:00" };
/** The meal being served, else the next one today. After dinner it stays on dinner, so people can rate it. */
export function mealNow(times: Times, now = nowIST()): { meal: Meal; state: "on" | "next" | "" } {
  const at = now.slice(11), meal = MEAL_IDS.find(m => at <= (times[m]?.[1] ?? ENDS[m])) ?? "dinner", t = times[meal];
  return { meal, state: !t || at > t[1] ? "" : at >= t[0] ? "on" : "next" };
}

const seesMess = (v: Viewer | null, hostelId: number) => livesIn(v, hostelId) || runsMess(v, hostelId);
const NOT_HERE = "Only people who live in this hostel can see this.";
/** Menu by day and meal: `week[0].lunch` is Monday's lunch. */
export function weekMenu(db: DB, v: Viewer | null, hostelId: number): Partial<Record<Meal, string>>[] {
  allow(seesMess(v, hostelId), NOT_HERE);
  const week: Partial<Record<Meal, string>>[] = DAYS.map(() => ({}));
  for (const r of all<{ day: number; meal: Meal; items: string }>(db, "select day, meal, items from mess_menu where hostel_id = ?", hostelId)) week[r.day][r.meal] = r.items;
  return week;
}
/** One tray of food as separate dishes. */
export const dishes = (items: string) => items.split(/[,\n]/).map(s => s.trim()).filter(Boolean);

export type Rated = { meal: Meal; n: number; avg: number | null; mine: number | null; note: string | null };
/** Today's ratings: the average, how many, and my own. */
export function ratingsToday(db: DB, v: Viewer | null, hostelId: number): Rated[] {
  allow(livesIn(v, hostelId), NOT_HERE);
  return all<Rated>(db, `select meal, count(*) n, round(avg(stars), 1) avg, max(case when user_id = ?1 then stars end) mine, max(case when user_id = ?1 then note end) note
    from mess_ratings where hostel_id = ?2 and day = ?3 group by meal`, v!.user.id, hostelId, todayIST());
}
export function rateMeal(db: DB, v: Viewer, input: Input): string {
  const hostel = v.hostel;
  allow(isVerified(v) && hostel !== null, "Only people who live in the hostel can rate its food.");
  const d = parse(z.object({ meal: z.enum(MEAL_IDS, "Choose a meal."), stars: z.coerce.number("Tap a star first.").int().min(1, "Tap a star first.").max(5), note: z.string().trim().max(200, "Keep your note under 200 characters.").default("") }), input);
  const today = todayIST(), from = messTimes(one<Hostel>(db, "select * from hostels where id = ?", hostel)!)[d.meal]?.[0];
  if (!weekMenu(db, v, hostel)[weekday(today)][d.meal]) throw new UserError("This meal is not on today's menu.");
  if (from && nowIST().slice(11) < from) throw new UserError(`You can rate ${MEALS[d.meal].toLowerCase()} once it starts, at ${clock("0000-00-00T" + from)}.`);
  run(db, `insert into mess_ratings (hostel_id, user_id, day, meal, stars, note) values (?,?,?,?,?,?)
    on conflict do update set stars = excluded.stars, note = excluded.note`, hostel, v.user.id, today, d.meal, d.stars, d.note);
  return "Thank you. The mess team sees your stars and note, not your name.";
}
/** The last two weeks for the mess team. Notes come in an order that says nothing about who wrote them. */
export function messRatings(db: DB, v: Viewer | null, hostelId: number) {
  allow(runsMess(v, hostelId), "Only the mess team can read the ratings.");
  const since = addDays(todayIST(), -14);
  return {
    meals: all<{ day: string; meal: Meal; n: number; avg: number }>(db, "select day, meal, count(*) n, round(avg(stars), 1) avg from mess_ratings where hostel_id = ? and day >= ? group by day, meal order by day desc, meal", hostelId, since),
    notes: all<{ day: string; meal: Meal; stars: number; note: string }>(db, "select day, meal, stars, note from mess_ratings where hostel_id = ? and day >= ? and note != '' order by day desc, meal, stars, note limit 60", hostelId, since),
  };
}

const time = z.union([z.literal(""), z.iso.time()], "Enter the time like 07:30.").default("");
/** Saves the whole week at once. Boxes are named "0-lunch" for Monday's lunch, "lunch-from" and "lunch-to". An empty box clears that meal. */
export function saveMenu(db: DB, v: Viewer, input: Input): string {
  const items = z.string().trim().max(200, "Keep each meal under 200 characters.").default("");
  const d = parse(z.object({ id: Id, mess_note: z.string().trim().max(300, "Keep the note under 300 characters.").default(""),
    ...Object.fromEntries(DAYS.flatMap((_, day) => MEAL_IDS.map(m => [`${day}-${m}`, items]))), ...Object.fromEntries(MEAL_IDS.flatMap(m => [[`${m}-from`, time], [`${m}-to`, time]])),
  }), input) as { id: number; mess_note: string } & Record<string, string>;
  allow(runsMess(v, d.id) && !!one(db, "select 1 from hostels where id = ?", d.id), "Only this hostel's mess team can write the menu.");
  const times: Times = {};
  for (const m of MEAL_IDS) {
    const from = d[`${m}-from`].slice(0, 5), to = d[`${m}-to`].slice(0, 5);
    if (!from && !to) continue;
    if (!from || !to || to <= from) throw new UserError(`${MEALS[m]} needs a start time and a later end time. Leave both empty if you are not sure.`);
    times[m] = [from, to];
  }
  run(db, "update hostels set mess_note = ?, mess_times = ? where id = ?", d.mess_note, Object.keys(times).length ? JSON.stringify(times) : "", d.id);
  run(db, "delete from mess_menu where hostel_id = ?", d.id);
  for (let day = 0; day < 7; day++) for (const m of MEAL_IDS) if (d[`${day}-${m}`]) run(db, "insert into mess_menu (hostel_id, day, meal, items) values (?,?,?,?)", d.id, day, m, d[`${day}-${m}`]);
  audit(db, v.user.id, "Saved mess menu", `hostel ${d.id}`);
  return "Menu saved for the whole week.";
}

// Issues

export type IssueRow = Omit<HostelIssue, "user_id" | "hostel_id"> & { votes: number; voted: number; mine: number; reporter: string | null };
/** Residents see what is broken and how many have the same problem. Only the secretary sees who reported it. */
export function issues(db: DB, v: Viewer | null, hostelId: number): IssueRow[] {
  allow(livesIn(v, hostelId) || runsHostel(v, hostelId), NOT_HERE);
  return all<IssueRow>(db, `select i.id, i.kind, i.place, i.text, i.status, i.reply, i.created_at, i.updated_at, i.user_id = ?1 mine, case when ?3 then u.name end reporter,
      (select count(*) from issue_votes x where x.issue_id = i.id) votes, exists (select 1 from issue_votes x where x.issue_id = i.id and x.user_id = ?1) voted
    from hostel_issues i join users u on u.id = i.user_id where i.hostel_id = ?2 and (i.status != 'done' or i.updated_at > datetime('now', '-30 days'))
    order by i.status = 'done', votes desc, i.id desc limit 100`, v!.user.id, hostelId, runsHostel(v, hostelId) ? 1 : 0);
}
const ROOM = /\b(room|rm)\b\s*(no\.?|number|#)?\s*[a-z]?-?\d/i;
export function reportIssue(db: DB, v: Viewer, input: Input): string {
  const hostel = v.hostel;
  allow(isVerified(v) && hostel !== null, "Only people who live in the hostel can report an issue in it.");
  const noRoom = (s: string) => !ROOM.test(s), ROOM_TEXT = "Leave out room numbers, because everyone in the hostel reads this. Tell your secretary the room in person.";
  const d = parse(z.object({
    kind: z.enum(ISSUE_KINDS, "Choose what the issue is about."),
    place: z.string("Say where it is.").trim().min(3, "Say where it is, such as second floor washroom.").max(60, "Keep the place under 60 characters.").refine(noRoom, ROOM_TEXT),
    text: z.string("Say what is wrong.").trim().min(5, "Say what is wrong.").max(400, "Keep it under 400 characters.").refine(noRoom, ROOM_TEXT),
  }), input);
  const { n } = one<{ n: number }>(db, "select count(*) n from hostel_issues where user_id = ? and hostel_id = ? and status != 'done'", v.user.id, hostel)!;
  if (n >= MAX_OPEN) throw new UserError(`You already have ${MAX_OPEN} open issues. Wait for an answer to one of them first.`);
  run(db, "insert into hostel_issues (hostel_id, user_id, kind, place, text) values (?,?,?,?,?)", hostel, v.user.id, d.kind, d.place, d.text);
  const slug = one<Hostel>(db, "select * from hostels where id = ?", hostel)!.slug;
  for (const s of secretaries(db, hostel)) if (s !== v.user.id) notify(db, s, `New hostel issue: ${d.kind}, ${d.place}.`, `/hostel/desk?h=${slug}`);
  return "Issue reported. You will be told when your secretary answers.";
}
const issueById = (db: DB, id: number) => one<HostelIssue>(db, "select * from hostel_issues where id = ?", id);
export function sameIssue(db: DB, v: Viewer, input: Input): string {
  const i = issueById(db, parse(z.object({ id: Id }), input).id);
  allow(!!i && livesIn(v, i.hostel_id), NOT_HERE);
  if (i.user_id === v.user.id) throw new UserError("You reported this one yourself.");
  if (i.status === "done") throw new UserError("This is marked as done. Report it again if it is still broken.");
  if (run(db, "delete from issue_votes where issue_id = ? and user_id = ?", i.id, v.user.id).changes) return "Taken back.";
  run(db, "insert into issue_votes (issue_id, user_id) values (?, ?)", i.id, v.user.id);
  return "Added. More people with the same problem move it up the list.";
}
export function answerIssue(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, status: z.enum(["open", "working", "done"], "Choose how far it is."), reply: z.string().trim().max(300, "Keep the reply under 300 characters.").default("") }), input), i = issueById(db, d.id);
  allow(!!i && runsHostel(v, i.hostel_id), NOT_YOURS);
  run(db, "update hostel_issues set status = ?, reply = ?, updated_at = datetime('now') where id = ?", d.status, d.reply, i.id);
  if (i.user_id === v.user.id || (d.status === i.status && d.reply === i.reply)) return "Saved.";
  notify(db, i.user_id, `${i.kind}, ${i.place}: ${ISSUE_STATUS[d.status].toLowerCase()}.${d.reply && ` ${d.reply}`}`, "/hostel/issues");
  return "Saved. The person who reported it has been told.";
}
/** For the person who reported it, or the secretary when it is abuse or a mistake. */
export function removeIssue(db: DB, v: Viewer, input: Input): string {
  const i = issueById(db, parse(z.object({ id: Id }), input).id), own = isVerified(v) && i?.user_id === v.user.id;
  allow(!!i && (own || runsHostel(v, i.hostel_id)), "Only the person who reported this or the secretary can remove it.");
  run(db, "delete from hostel_issues where id = ?", i.id);
  if (!own) { audit(db, v.user.id, "Removed hostel issue", `hostel ${i.hostel_id}`, `${i.kind}, ${i.place}`); notify(db, i.user_id, `Your mess secretary removed your issue: ${i.kind}, ${i.place}.`, "/hostel/issues"); }
  return "Issue removed.";
}
