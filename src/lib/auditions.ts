import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { askedOf, LIMITS, QUESTION_TYPES, type Answers, type Question, type Round } from "./audition-kit";
import { all, audit, notify, one, run, type Application, type Audition, type AuditionSlot, type Club, type DB, type User } from "./db";
import { clock, longDate, nowIST, plural, shortDate, todayIST } from "./format";
import { STAGES } from "./options";
import { canRunAuditions, whyCannotApply, type Viewer } from "./permissions";

type Input = FormData | Record<string, unknown>;
type Person = Pick<User, "name" | "kind" | "year" | "branch" | "passout_year">;
const json = <T,>(s: string) => JSON.parse(s) as T;
export const list = (s: string) => json<string[]>(s);
export const formOf = (a: Pick<Audition, "form">) => json<Question[]>(a.form);
/** An audition always has at least one round. */
export const roundsOf = (a: Pick<Audition, "rounds">): Round[] => { const r = json<Round[]>(a.rounds); return r.length ? r : [{ name: "Audition", about: "" }]; };
export const answersOf = (a: Pick<Application, "answers">) => json<Answers>(a.answers);
export const isOpen = (a: Pick<Audition, "status" | "closes_on" | "draft">) => !a.draft && a.status === "open" && a.closes_on >= todayIST();
const RUNNING = "('applied','shortlisted','audition','waitlisted')";
export const running = (stage: string) => RUNNING.includes(`'${stage}'`);
export const slotLine = (s: Pick<AuditionSlot, "starts_at" | "venue">) => `${longDate(s.starts_at)}, ${clock(s.starts_at)}, ${s.venue}`;

// Reading

/** Auditions that are open, and closed ones where this person is still waiting for a result. Never a draft. */
export const auditionsFor = (db: DB, clubId: number, viewerId: number | null) => all<Audition>(db,
  `select a.* from auditions a where a.club_id = ? and a.draft = 0 and ((a.status = 'open' and a.closes_on >= ?) or exists
     (select 1 from applications ap where ap.audition_id = a.id and ap.user_id = ? and ap.stage in ${RUNNING}))
   order by a.closes_on`, clubId, todayIST(), viewerId);
export type AuditionPage = Audition & Pick<Club, "slug" | "palette" | "texture"> & { club: string };
const PAGE = "select a.*, c.slug, c.palette, c.texture, c.name club from auditions a join clubs c on c.id = a.club_id and c.status = 'active' where a.id = ?";
/** One audition of a live club. A draft does not exist for applicants. */
export const auditionById = (db: DB, id: number) => one<AuditionPage>(db, `${PAGE} and a.draft = 0`, id);
/** What applicants may know about their own application. A result that is not out yet, attendance and marks are never in here. */
const MINE = "ap.id, ap.audition_id, ap.user_id, ap.role, ap.role2, ap.answers, ap.stage, ap.round, ap.slot, ap.slot_id, ap.note_to_applicant, ap.created_at, ap.updated_at";
export type Mine = Omit<Application, "decision" | "decision_note" | "came">;
export const myApplication = (db: DB, userId: number, auditionId: number) => one<Mine>(db, `select ${MINE} from applications ap where ap.user_id = ? and ap.audition_id = ?`, userId, auditionId);

export type OpenSlot = AuditionSlot & { left: number };
/** Times an invited person can choose. Shows how many places are left, never who has the others. */
export function slotsForMe(db: DB, v: Viewer, auditionId: number): OpenSlot[] {
  const a = myApplication(db, v.user.id, auditionId);
  if (!a || (a.stage !== "shortlisted" && a.stage !== "audition")) return [];
  return all<OpenSlot>(db, `select s.*, s.places - (select count(*) from applications x where x.slot_id = s.id and x.stage = 'audition') "left"
    from audition_slots s where s.audition_id = ? and s.round = ? and s.starts_at > ? order by s.starts_at, s.id`, a.audition_id, a.round, nowIST());
}

type Counted = Audition & { applied: number; waiting: number };
/** Every audition of a club for its audition team, drafts first. */
export function clubAuditions(db: DB, v: Viewer, clubId: number) {
  allow(canRunAuditions(v, clubId), "Only this club's audition team can open this.");
  return all<Counted>(db, `select a.*, (select count(*) from applications ap where ap.audition_id = a.id and ap.stage != 'withdrawn') applied,
      (select count(*) from applications ap where ap.audition_id = a.id and ap.stage = 'applied') waiting
    from auditions a where a.club_id = ? order by a.draft desc, a.closes_on desc, a.id desc`, clubId);
}
/** Numbers only. This is all that the council sees. */
export const stageCounts = (db: DB, clubId: number) => all<{ stage: Application["stage"]; n: number }>(db,
  "select ap.stage, count(*) n from applications ap join auditions a on a.id = ap.audition_id where a.club_id = ? group by ap.stage", clubId);

const forTeam = (db: DB, v: Viewer, auditionId: number) => {
  const a = one<AuditionPage>(db, PAGE, auditionId);
  allow(!!a && canRunAuditions(v, a.club_id), "Only this club's audition team can open this.");
  return a;
};
export const deskAudition = forTeam;

export type Mark = { user_id: number; name: string; scores: Record<string, number>; note: string; aside: number };
export type Applicant = Person & Omit<Application, "audition_id"> & { marks: Mark[]; mine: Mark | null; score: number | null; markers: number };
const average = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null);
/**
 * Applicants with their answers, for this club's audition team only.
 * Other people's marks stay out until this person has given their own, so nobody copies the first opinion.
 */
export function applicants(db: DB, v: Viewer, auditionId: number): Applicant[] {
  const a = forTeam(db, v, auditionId), criteria = list(a.criteria);
  const marks = Map.groupBy(all<Omit<Mark, "scores"> & { scores: string; application_id: number }>(db,
    `select m.application_id, m.user_id, u.name, m.scores, m.note, m.aside from application_marks m join applications ap on ap.id = m.application_id join users u on u.id = m.user_id
     where ap.audition_id = ? order by m.updated_at`, a.id), m => m.application_id);
  return all<Person & Application>(db,
    `select ap.*, u.name, u.kind, u.year, u.branch, u.passout_year from applications ap join users u on u.id = ap.user_id
     where ap.audition_id = ? and ap.stage != 'withdrawn' order by ap.created_at, ap.id`, a.id).map(({ audition_id: _, ...p }) => {
    const every = (marks.get(p.id) ?? []).map(({ application_id: _a, ...m }) => ({ ...m, scores: json<Record<string, number>>(m.scores) }));
    const mine = every.find(m => m.user_id === v.user.id) ?? null, given = every.filter(m => !m.aside);
    const own = p.user_id === v.user.id; // Someone who joined the team after applying learns nothing about themselves.
    return {
      ...p, decision: own ? "" : p.decision, decision_note: own ? "" : p.decision_note, mine: own ? null : mine, marks: mine && !own ? every : [], markers: own ? 0 : given.length,
      score: mine && !own ? average(given.map(m => average(criteria.map(c => m.scores[c]).filter(Boolean))).filter(n => n !== null)) : null,
    };
  });
}
export type DeskSlot = AuditionSlot & { people: { id: number; user_id: number; name: string; role: string; came: number | null }[] };
export function deskSlots(db: DB, v: Viewer, auditionId: number): DeskSlot[] {
  const a = forTeam(db, v, auditionId);
  const people = Map.groupBy(all<DeskSlot["people"][number] & { slot_id: number }>(db,
    `select ap.id, ap.user_id, ap.slot_id, u.name, ap.role, ap.came from applications ap join users u on u.id = ap.user_id where ap.audition_id = ? and ap.slot_id is not null and ap.stage = 'audition' order by ap.id`, a.id), p => p.slot_id);
  return all<AuditionSlot>(db, "select * from audition_slots where audition_id = ? order by starts_at, id", a.id)
    .map(s => ({ ...s, people: (people.get(s.id) ?? []).map(({ slot_id: _, ...p }) => p) }));
}

// Applying

/** Checks one answer against its question. Photos were stored before this runs, so `photos` holds their file names. */
function answer(q: Question, form: FormData, photos: Record<string, string>, old?: string | string[]): string | string[] {
  const skip = () => { if (q.need) throw new UserError(`Please answer: ${q.label}`); };
  if (q.type === "photo") {
    const name = photos[q.id] ?? (typeof old === "string" ? old : "");
    if (!name) skip();
    return name;
  }
  if (q.type === "many") {
    const picked = form.getAll(q.id).map(String).filter(x => q.options.includes(x));
    if (!picked.length) skip();
    return picked;
  }
  const text = String(form.get(q.id) ?? "").trim();
  if (!text) { skip(); return ""; }
  if (text.length > LIMITS.answer) throw new UserError("Keep each answer under 2,000 characters.");
  if (q.type === "one" && !q.options.includes(text)) throw new UserError(`Choose one answer: ${q.label}`);
  if (q.type === "yes" && text !== "Yes" && text !== "No") throw new UserError(`Choose yes or no: ${q.label}`);
  if (q.type === "link" && !(/^https?:\/\//i.test(text) && URL.canParse(text))) throw new UserError(`Paste a full link that starts with https:// for: ${q.label}`);
  return text;
}

/** Whether this person may send or change an application now. The photos of a form are stored only after this. */
export function checkApply(db: DB, v: Viewer, auditionId: number) {
  const a = auditionById(db, auditionId);
  allow(!!a, "This audition does not exist.");
  const mine = myApplication(db, v.user.id, a.id), changing = mine?.stage === "applied";
  const why = whyCannotApply(v, a, changing ? undefined : mine);
  if (why) throw new UserError(why);
  return { a, mine, changing };
}

/** Sends an application, or changes one that the team has not moved yet. */
export function applyToAudition(db: DB, v: Viewer, form: FormData, photos: Record<string, string> = {}) {
  const { a, mine, changing } = checkApply(db, v, Number(form.get("audition")));
  const roles = list(a.roles), role = String(form.get("role") ?? ""), second = String(form.get("role2") ?? "");
  if (!roles.includes(role)) throw new UserError("Choose what you are applying for.");
  const role2 = roles.includes(second) && second !== role ? second : "";
  const old = mine ? answersOf(mine) : {};
  const answers = Object.fromEntries(askedOf(formOf(a), role, role2).map(q => [q.id, answer(q, form, photos, old[q.id])]));
  if (changing) {
    run(db, "update applications set role = ?, role2 = ?, answers = ?, updated_at = datetime('now') where id = ?", role, role2, JSON.stringify(answers), mine!.id);
    return "Changes saved.";
  }
  // The conflict is a person applying again after withdrawing. Anything else was refused above.
  run(db, `insert into applications (audition_id, user_id, role, role2, answers) values (?, ?, ?, ?, ?)
    on conflict (audition_id, user_id) do update set role = excluded.role, role2 = excluded.role2, answers = excluded.answers, stage = 'applied', round = 1, slot = '', slot_id = null, came = null,
      decision = '', decision_note = '', note_to_applicant = '', created_at = datetime('now'), updated_at = datetime('now')`, a.id, v.user.id, role, role2, JSON.stringify(answers));
  for (const { user_id } of all<{ user_id: number }>(db, `select distinct r.user_id from roles r join users u on u.id = r.user_id and u.suspended = 0 where r.club_id = ? and (r.ends_at is null or datetime(r.ends_at) > datetime('now'))
      and (r.role = 'coordinator' or (r.role = 'core' and exists (select 1 from json_each(r.can) where value = 'auditions')))`, a.club_id))
    notify(db, user_id, `${v.user.name} applied to ${a.club} for ${role}.`, desk(a));
  return "Application sent.";
}
const desk = (a: Pick<AuditionPage, "slug" | "id">, tab = "") => `/clubs/${a.slug}/manage/auditions/${a.id}${tab}`;
const pass = (a: Pick<AuditionPage, "slug" | "id">) => `/clubs/${a.slug}/apply?a=${a.id}`;

export function withdrawApplication(db: DB, v: Viewer, applicationId: number) {
  const a = one<Application>(db, "select * from applications where id = ?", applicationId);
  allow(!!a && a.user_id === v.user.id, "You can only withdraw your own application.");
  if (!running(a.stage)) throw new UserError("This application is already finished.");
  run(db, "update applications set stage = 'withdrawn', answers = '{}', slot = '', slot_id = null, decision = '', decision_note = '', updated_at = datetime('now') where id = ?", a.id);
  run(db, "delete from application_marks where application_id = ?", a.id);
  return "Application withdrawn.";
}

type Booking = Application & { slug: string; club: string; person: string; club_id: number };
const booking = (db: DB, id: number) => one<Booking>(db, `select ap.*, c.slug, c.name club, u.name person, au.club_id from applications ap join auditions au on au.id = ap.audition_id
  join clubs c on c.id = au.club_id join users u on u.id = ap.user_id where ap.id = ?`, id);
function putInSlot(db: DB, a: Booking, slotId: number, whose: "your" | "their") {
  if (a.stage !== "shortlisted" && a.stage !== "audition") throw new UserError(whose === "your" ? "You can choose a time after the club invites you." : `Invite ${a.person} to a round first.`);
  const s = one<AuditionSlot>(db, "select * from audition_slots where id = ? and audition_id = ? and round = ?", slotId, a.audition_id, a.round);
  if (!s) throw new UserError("This time does not exist any more. Choose another one.");
  if (s.starts_at <= nowIST()) throw new UserError("This time has passed. Choose another one.");
  if (one<{ n: number }>(db, "select count(*) n from applications where slot_id = ? and stage = 'audition' and id != ?", s.id, a.id)!.n >= s.places) throw new UserError("Someone just took the last place. Choose another time.");
  const clash = one<{ club: string }>(db, `select c.name club from applications ap join audition_slots s on s.id = ap.slot_id join auditions au on au.id = ap.audition_id join clubs c on c.id = au.club_id
    where ap.user_id = ? and ap.id != ? and ap.stage = 'audition' and s.starts_at < ? and s.ends_at > ?`, a.user_id, a.id, s.ends_at, s.starts_at);
  // The team is not told which other club it is.
  if (clash) throw new UserError(whose === "your" ? `You have your ${clash.club} audition at that time. Choose another one.` : `${a.person} has something else at that time.`);
  run(db, "update applications set stage = 'audition', slot_id = ?, slot = ?, came = null, updated_at = datetime('now') where id = ?", s.id, slotLine(s), a.id);
  return s;
}
/** An invited person books a time, or moves to another one. */
export function bookSlot(db: DB, v: Viewer, applicationId: number, slotId: number) {
  const a = booking(db, applicationId);
  allow(!!a && a.user_id === v.user.id, "You can only choose a time for your own application.");
  const now = a.slot_id && one<AuditionSlot>(db, "select * from audition_slots where id = ?", a.slot_id);
  if (now && now.starts_at <= nowIST()) throw new UserError("Your time has already started. Write to the club in its open chat.");
  return `Booked: ${slotLine(putInSlot(db, a, slotId, "your"))}`;
}

// Setting up an audition

const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`).default("");
const names = (what: string, max: number, letters: number) => z.array(z.string().trim().max(letters, `Keep each ${what} under ${letters} characters.`)).default([])
  .transform(a => [...new Set(a.filter(Boolean))]).pipe(z.array(z.string()).max(max, `Use at most ${max} of each: ${what}.`));
const Setup = z.object({
  id: z.number().int().optional(), club: z.number().int(), draft: z.boolean(),
  title: z.string().trim().min(3, "Give the audition a title.").max(100, "Keep the title under 100 characters."),
  about: text(1000, "the details"), prepare: text(1000, "how to prepare"),
  roles: names("role", LIMITS.roles, 60),
  form: z.array(z.object({
    id: z.string().regex(/^q\d{1,6}$/), type: z.enum(Object.keys(QUESTION_TYPES) as [Question["type"], ...Question["type"][]]), label: z.string().trim().min(3, "Write each question, or remove the empty one.").max(200, "Keep each question under 200 characters."),
    help: text(200, "the help line"), options: names("answer to choose", LIMITS.options, 80), need: z.boolean(), roles: z.array(z.string()).default([]),
  })).max(LIMITS.questions, `Ask at most ${LIMITS.questions} questions. Short forms get more applicants.`)
    .refine(f => new Set(f.map(q => q.id)).size === f.length, "Two questions share one id. Reload the page and try again.")
    .refine(f => f.filter(q => q.type === "photo").length <= 1, "Ask for one photo at most. For more, ask for a link.")
    .refine(f => f.every(q => (q.type !== "one" && q.type !== "many") || q.options.length > 1), "Give at least two answers to choose from."),
  rounds: z.array(z.object({ name: z.string().trim().min(2, "Name each round, or remove the empty one.").max(40, "Keep the name of a round under 40 characters."), about: text(200, "each round's details") })).max(LIMITS.rounds, `Use at most ${LIMITS.rounds} rounds.`),
  criteria: names("thing you mark", LIMITS.criteria, 40), years: z.array(z.number().int().min(1).max(4)).default([]),
  places: z.number().int().min(1).max(500).nullable().default(null),
  closes_on: z.iso.date("Choose the last date to apply."), results_on: z.union([z.literal(""), z.iso.date()]).default(""),
});
export type SetupInput = z.input<typeof Setup>;
/** Saves a new audition or changes one. Once somebody has applied, roles, questions and years stay as they were for everyone. */
export function saveAudition(db: DB, v: Viewer, input: Record<string, unknown>): { id: number; slug: string; message: string } {
  const d = parse(Setup, input);
  const old = d.id ? forTeam(db, v, d.id) : undefined;
  const c = one<Club>(db, "select * from clubs where id = ? and status = 'active'", old?.club_id ?? d.club);
  allow(!!c && canRunAuditions(v, c.id));
  const live = !!old && !old.draft, locked = live && !!one(db, "select 1 from applications where audition_id = ?", old.id);
  if (live && d.draft) throw new UserError("This audition is already open. Close it instead.");
  if (!d.draft) {
    if (!d.roles.length) throw new UserError("Add at least one role people can apply for.");
    if ((!live || d.closes_on !== old.closes_on) && d.closes_on < todayIST()) throw new UserError("The last date to apply cannot be in the past.");
    if (d.results_on && d.results_on < d.closes_on) throw new UserError("The result date has to be after the last date to apply.");
  }
  const roles = locked ? list(old.roles) : d.roles;
  const form = (locked ? formOf(old) : d.form).map(q => ({ ...q, options: q.type === "one" || q.type === "many" ? q.options : [], roles: q.roles.filter(r => roles.includes(r)) }));
  // People may already be in a later round, so rounds can be reworded but not taken away.
  if (locked && d.rounds.length < roundsOf(old).length) throw new UserError("People have already applied, so a round can't be removed.");
  const values = [d.title, d.about, d.prepare, JSON.stringify(roles), JSON.stringify(form), JSON.stringify(d.rounds), JSON.stringify(d.criteria), locked ? old.years : JSON.stringify(d.years), d.places, d.closes_on, d.results_on, d.draft ? 1 : 0];
  let id = old?.id ?? 0;
  if (old) run(db, "update auditions set title = ?, about = ?, prepare = ?, roles = ?, form = ?, rounds = ?, criteria = ?, years = ?, places = ?, closes_on = ?, results_on = ?, draft = ? where id = ?", ...values, id);
  else id = Number(run(db, "insert into auditions (title, about, prepare, roles, form, rounds, criteria, years, places, closes_on, results_on, draft, club_id, created_by) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ...values, c.id, v.user.id).lastInsertRowid);
  if (d.draft) return { id, slug: c.slug, message: "Draft saved. Only your team can see it." };
  audit(db, v.user.id, live ? "Changed audition" : "Opened audition", `audition ${id}`, `${c.name}: ${d.title}`);
  if (live) {
    if (d.closes_on !== old.closes_on) for (const p of all<{ user_id: number }>(db, "select user_id from applications where audition_id = ? and stage = 'applied'", id)) notify(db, p.user_id, `${c.name} now takes applications till ${longDate(d.closes_on)}.`, pass({ id, slug: c.slug }));
    return { id, slug: c.slug, message: locked ? "Saved. Roles and questions stay the same because people have applied." : "Saved." };
  }
  for (const f of all<{ user_id: number }>(db, "select user_id from follows where club_id = ? and user_id != ?", c.id, v.user.id)) notify(db, f.user_id, `${c.name} auditions are open till ${longDate(d.closes_on)}.`, pass({ id, slug: c.slug }), "clubs");
  return { id, slug: c.slug, message: "Audition opened. Your followers have been told." };
}

/** Stops or restarts applications. Drafts are thrown away. */
export function setAuditionOpen(db: DB, v: Viewer, auditionId: number, open: boolean) {
  const a = forTeam(db, v, auditionId);
  if (a.draft) { run(db, "delete from auditions where id = ?", a.id); return "Draft deleted."; }
  if (open && a.closes_on < todayIST()) throw new UserError("The last date has passed. Edit the audition and choose a later one.");
  run(db, "update auditions set status = ? where id = ?", open ? "open" : "closed", a.id);
  audit(db, v.user.id, open ? "Reopened audition" : "Closed audition", `audition ${a.id}`, `${a.club}: ${a.title}`);
  return open ? "Applications are open again." : "Applications are closed. You can still review the people who applied.";
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const stamp = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose the time.");
const Slots = z.object({
  audition: z.coerce.number(), round: z.coerce.number().int().min(1), day: z.iso.date("Choose the day."), from: time, until: time,
  minutes: z.coerce.number().int().min(3, "Give each person at least 3 minutes.").max(240, "Keep a time under 4 hours."), gap: z.coerce.number().int().min(0).max(60).default(0),
  places: z.coerce.number().int().min(1).max(100, "At most 100 people at one time."), venue: z.string().trim().min(2, "Write where people should come.").max(100, "Keep the place under 100 characters."),
});
/** Makes a row of times, for example every 10 minutes from 5 pm to 7 pm, and tells invited people who have none yet. */
export function addSlots(db: DB, v: Viewer, input: Input) {
  const d = parse(Slots, input), a = forTeam(db, v, d.audition);
  if (d.round > roundsOf(a).length) throw new UserError("Choose a round of this audition.");
  const start = minutes(d.from), end = minutes(d.until);
  if (end <= start) throw new UserError("The end has to be after the start.");
  if (`${d.day}T${d.from}` <= nowIST()) throw new UserError("Choose a time that is still to come.");
  const times: string[][] = [];
  for (let t = start; t + d.minutes <= end; t += d.minutes + d.gap) times.push([`${d.day}T${stamp(t)}`, `${d.day}T${stamp(t + d.minutes)}`]);
  if (!times.length) throw new UserError(`${d.minutes} minutes do not fit between the start and the end.`);
  if (times.length > 100) throw new UserError("That makes more than 100 times. Choose a shorter day or longer times.");
  for (const [from, to] of times) run(db, "insert into audition_slots (audition_id, starts_at, ends_at, venue, places, round) values (?,?,?,?,?,?)", a.id, from, to, d.venue, d.places, d.round);
  for (const p of all<{ user_id: number }>(db, "select user_id from applications where audition_id = ? and stage = 'shortlisted' and round = ?", a.id, d.round)) notify(db, p.user_id, `Choose your ${a.club} audition time.`, pass(a));
  return `${plural(times.length, "time")} added on ${longDate(d.day)}.`;
}
/** Takes a time away. A person who had booked it is told and can choose again. */
export function removeSlot(db: DB, v: Viewer, slotId: number) {
  const s = one<AuditionSlot>(db, "select * from audition_slots where id = ?", slotId);
  allow(!!s);
  const a = forTeam(db, v, s.audition_id);
  if (s.starts_at <= nowIST() && one(db, "select 1 from applications where slot_id = ?", s.id)) throw new UserError("This time has already happened, so it stays in the list.");
  for (const p of all<{ id: number; user_id: number }>(db, "select id, user_id from applications where slot_id = ? and stage = 'audition'", s.id)) {
    run(db, "update applications set stage = 'shortlisted', slot = '', slot_id = null, updated_at = datetime('now') where id = ?", p.id);
    notify(db, p.user_id, `${a.club} cancelled your time on ${shortDate(s.starts_at)}, ${clock(s.starts_at)}. Choose another one.`, pass(a));
  }
  run(db, "delete from audition_slots where id = ?", s.id);
  return "Time removed.";
}
export function giveSlot(db: DB, v: Viewer, applicationId: number, slotId: number) {
  const a = mayDecide(db, v, applicationId), s = putInSlot(db, a, slotId, "their");
  notify(db, a.user_id, `Your ${a.club} audition: ${slotLine(s)}`, pass({ id: a.audition_id, slug: a.slug }));
  return `${a.person} has been told: ${slotLine(s)}`;
}
export function setCame(db: DB, v: Viewer, applicationId: number, came: boolean) {
  const a = mayDecide(db, v, applicationId);
  if (a.stage !== "audition") throw new UserError(`${a.person} has no time booked.`);
  run(db, "update applications set came = ? where id = ?", came ? 1 : 0, a.id);
  return came ? `${a.person} is here.` : `${a.person} did not come.`;
}

// Reviewing people

/** The stored application, if this person may decide on it. Never for one's own. */
function mayDecide(db: DB, v: Viewer, id: number): Booking {
  const a = booking(db, id);
  allow(!!a && canRunAuditions(v, a.club_id));
  allow(a.user_id !== v.user.id, "Another person from the team has to decide on your own application.");
  return a;
}

const MarkInput = z.object({ id: z.coerce.number(), note: text(1000, "your note"), aside: z.string().optional() });
/** One person's marks. Someone who knows the applicant steps aside, and their marks do not count. */
export function giveMarks(db: DB, v: Viewer, form: FormData) {
  const d = parse(MarkInput, form), a = mayDecide(db, v, d.id);
  if (a.stage === "withdrawn") throw new UserError(`${a.person} has withdrawn this application.`);
  const criteria = list(one<Audition>(db, "select * from auditions where id = ?", a.audition_id)!.criteria), aside = d.aside ? 1 : 0;
  const scores = Object.fromEntries(criteria.flatMap((c, i) => { const n = Number(form.get(`s${i}`)); return Number.isInteger(n) && n >= 1 && n <= 5 ? [[c, n]] : []; }));
  if (!aside && Object.keys(scores).length < criteria.length) throw new UserError("Give a mark for each point, or say that you know this person.");
  const all5 = Object.values(scores);
  run(db, `insert into application_marks (application_id, user_id, stars, scores, note, aside) values (?,?,?,?,?,?)
    on conflict (application_id, user_id) do update set stars = excluded.stars, scores = excluded.scores, note = excluded.note, aside = excluded.aside, updated_at = datetime('now')`,
    a.id, v.user.id, aside || !all5.length ? 0 : Math.round(average(all5)!), JSON.stringify(aside ? {} : scores), d.note, aside);
  return aside ? "You stepped aside for this person." : `Marks saved for ${a.person}.`;
}

const picked = z.array(z.coerce.number().int()).min(1, "Choose at least one person.").max(300);
/** Invites people to a round. They are told at once and choose a time themselves. */
export function invite(db: DB, v: Viewer, ids: unknown[], round: number, note = "") {
  const people = parse(picked, ids as unknown as Record<string, unknown>).map(id => mayDecide(db, v, id)), message = parse(z.object({ note: text(500, "the note") }), { note }).note;
  let sent = 0;
  for (const a of people) {
    const rounds = roundsOf(one<Audition>(db, "select * from auditions where id = ?", a.audition_id)!);
    if (!Number.isInteger(round) || round < 1 || round > rounds.length) throw new UserError("Choose a round of this audition.");
    if (!running(a.stage)) throw new UserError(`${a.person} is marked "${STAGES[a.stage]}". Take them out of your choice.`);
    if (a.stage !== "applied" && a.round >= round) continue; // Already in this round or a later one.
    run(db, "update applications set stage = 'shortlisted', round = ?, slot = '', slot_id = null, came = null, decision = '', decision_note = '', note_to_applicant = ?, updated_at = datetime('now') where id = ?", round, message, a.id);
    audit(db, v.user.id, "Moved application", `application ${a.id}`, `${a.club}: ${rounds[round - 1].name}`);
    const times = one(db, "select 1 from audition_slots where audition_id = ? and round = ? and starts_at > ?", a.audition_id, round, nowIST());
    notify(db, a.user_id, `${a.club} invites you to ${rounds[round - 1].name}. ${times ? "Choose your time." : "You get an alert when you can choose a time."}`, pass({ id: a.audition_id, slug: a.slug }));
    sent++;
  }
  if (!sent) throw new UserError("They are already in this round.");
  return `${plural(sent, "person", "people")} invited.`;
}

const Decide = z.object({ decision: z.enum(["selected", "waitlisted", "not_selected", ""]), note: text(500, "the note") });
/** Writes down a result. Nobody is told until the results go out together. */
export function decide(db: DB, v: Viewer, ids: unknown[], input: Record<string, unknown>) {
  const people = parse(picked, ids as unknown as Record<string, unknown>).map(id => mayDecide(db, v, id)), d = parse(Decide, input);
  for (const a of people) {
    if (!running(a.stage)) throw new UserError(`${a.person} already has a result.`);
    // Leaves updated_at alone: the applicant can see it, and it would hint that a result is ready.
    run(db, "update applications set decision = ?, decision_note = ? where id = ?", d.decision, d.decision ? d.note : "", a.id);
  }
  const who = people.length === 1 ? people[0].person : plural(people.length, "person", "people");
  return d.decision ? `${who}: ${STAGES[d.decision].toLowerCase()}. They are told when you send the results.` : `Result cleared for ${who}.`;
}

/** Sends every result that is ready. Selected people become members. */
export function sendResults(db: DB, v: Viewer, auditionId: number) {
  const a = forTeam(db, v, auditionId);
  const ready = all<{ id: number; user_id: number; decision: "selected" | "waitlisted" | "not_selected"; decision_note: string; stage: string }>(db,
    `select id, user_id, decision, decision_note, stage from applications where audition_id = ? and decision != '' and stage in ${RUNNING} and user_id != ?`, a.id, v.user.id)
    .filter(p => p.decision !== p.stage);
  if (!ready.length) throw new UserError("No new results to send. First mark people as selected, waiting or not selected.");
  for (const p of ready) {
    run(db, "update applications set stage = ?, note_to_applicant = ?, decision = '', decision_note = '', slot = '', slot_id = null, updated_at = datetime('now') where id = ?", p.decision, p.decision_note, p.id);
    audit(db, v.user.id, "Sent audition result", `application ${p.id}`, a.club);
    if (p.decision === "selected" && !one(db, "select 1 from roles where user_id = ? and club_id = ? and (ends_at is null or datetime(ends_at) > datetime('now'))", p.user_id, a.club_id)) {
      run(db, "insert into roles (user_id, role, club_id, title) values (?, 'member', ?, 'Member')", p.user_id, a.club_id);
      audit(db, v.user.id, "Gave role", `user ${p.user_id}`, `Member of ${a.club}`);
    }
    notify(db, p.user_id, { selected: `${a.club} selected you. You are now a member.`, waitlisted: `You are on the waiting list of ${a.club}.`, not_selected: `Your ${a.club} result is here.` }[p.decision], pass(a));
  }
  return `${plural(ready.length, "result")} sent.`;
}

/** File names of photos in these answers, so they can be served or deleted. */
const photosIn = (form: string, answers: string) => { const a = json<Answers>(answers); return json<Question[]>(form).filter(q => q.type === "photo").map(q => a[q.id]).filter((x): x is string => typeof x === "string" && !!x); };
/** A photo in an application opens for the person who sent it and for the audition team of that club. */
export function canSeeAuditionPhoto(db: DB, v: Viewer | null, file: string): boolean {
  if (!v) return false;
  return all<{ form: string; answers: string; user_id: number; club_id: number; stage: string }>(db, "select a.form, ap.answers, ap.user_id, a.club_id, ap.stage from applications ap join auditions a on a.id = ap.audition_id where instr(ap.answers, ?) > 0", file)
    .some(r => photosIn(r.form, r.answers).includes(file) && (r.user_id === v.user.id || (r.stage !== "withdrawn" && canRunAuditions(v, r.club_id))));
}
export const auditionPhotosOf = (db: DB, userId: number) => all<{ form: string; answers: string }>(db, "select a.form, ap.answers from applications ap join auditions a on a.id = ap.audition_id where ap.user_id = ?", userId).flatMap(r => photosIn(r.form, r.answers));
