import { COLLEGE } from "../college/college";
import { randomBytes } from "node:crypto";
import type { SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { AUDIENCES, connectedSql, notBlockedSql, visibleSql } from "./audience";
import { all, audit, notify, one, run, type DB, type Plan, type PlanMember } from "./db";
import { addDays, clock, longDate, plural, shortDate, todayIST } from "./format";
import type { Person } from "./people";
import { placeName } from "./places";
import { canStartPlan, isVerified, ownsPlan, type Viewer } from "./permissions";
import { contains } from "./study";

export const COLLEGE_CITY = COLLEGE.city;
export const DIRECTIONS = { home: "Going home", back: "Coming back" } as const;
export type Direction = keyof typeof DIRECTIONS;
export const TRANSPORT = { train: "Train", bus: "Bus", car: "Car", flight: "Flight" } as const;
export const OUTINGS = {
  movie: "Movie", concert: "Concert", food: "Food", trip: "Trek or trip", match: "Match", exhibition: "Exhibition", walk: "Temple or walk", other: "Something else",
} as const;
export type OutingType = keyof typeof OUTINGS;
export const PLAN_AUDIENCES = { everyone: AUDIENCES.everyone, connections: AUDIENCES.connections, circle: AUDIENCES.circle };
export const MAX_OPEN = 5;
export const MAX_DAYS = 120;

export type PlanRow = Pick<Plan, "id" | "kind" | "type" | "title" | "about" | "from_place" | "to_place" | "on_date" | "transport" | "number" | "places" | "audience" | "join_by" | "women_only" | "cost" | "status"> & {
  /** The city at the other end of a journey. Empty for an outing. */
  city: string;
  /** Exact time. Empty for a journey that the viewer is not in; they get only `part`, such as "Evening". */
  at_time: string; part: string;
  /** Empty unless the viewer is in. */
  meet: string;
  /** Null when this account is suspended. */
  starter: Person | null;
  /** Who joined. Only people who are in see everyone; others see their own connections. */
  people: Person[];
  /** Everyone who is in, with the starter. */
  count: number;
  /** Null when there is no limit. */
  left: number | null;
  mine: "starter" | "in" | "asked" | null;
  /** Requests waiting for an answer. Always 0 for someone else's plan. */
  waiting: number;
  /** How many people whom the viewer blocked are in. */
  avoid: number;
};

const PERSON = "json_object('id', id, 'name', name, 'kind', kind, 'year', year, 'branch', branch, 'passout_year', passout_year)";
/** SQL: member `m`, who is user `u`, really takes part in plan `p`. A block between them and the starter ends it at once, also for the chat. */
export const TAKES_PART = `u.suspended = 0 and (p.women_only = 0 or u.women = 'yes') and ${notBlockedSql("m.user_id", "p.created_by")}`;
const memberSql = (me: number, statuses: string) => `exists (select 1 from plan_members m join users u on u.id = m.user_id where m.plan_id = p.id and m.user_id = ${me} and m.status in (${statuses}) and ${TAKES_PART})`;
/** SQL: this person may see plan `p`. Women-only plans exist only for women the council has confirmed. Past plans stay open for those who were in. */
export const planSeenSql = (v: Viewer) => `p.status != 'removed' and (p.women_only = 0 or exists (select 1 from users w where w.id = ${v.user.id} and w.women = 'yes'))
  and (${memberSql(v.user.id, "'in','asked'")} or (p.on_date >= '${todayIST()}' and ${visibleSql("p.created_by", "p.audience", v.user.id)}
    and exists (select 1 from users s where s.id = p.created_by and s.suspended = 0 and s.verified = 1)))`;
const CITY = "case when p.kind != 'journey' then '' when p.type = 'home' then p.to_place else p.from_place end";
const PART = `case when p.at_time = '' then '' when p.at_time < '05:00' then 'Night' when p.at_time < '09:00' then 'Early morning' when p.at_time < '12:00' then 'Morning'
  when p.at_time < '17:00' then 'Afternoon' when p.at_time < '21:00' then 'Evening' else 'Night' end`;

function rows(db: DB, v: Viewer | null, where: string, args: SQLInputValue[] = []): PlanRow[] {
  if (!isVerified(v)) return [];
  const me = v.user.id, joined = `from plan_members m join users u on u.id = m.user_id where m.plan_id = p.id and m.status = 'in' and ${TAKES_PART}`;
  return all<Omit<PlanRow, "left" | "starter" | "people" | "mine"> & { starter: string; people: string; my: PlanMember["status"] | null; joiners: number }>(db,
    `select p.id, p.kind, p.type, p.title, p.about, p.from_place, p.to_place, p.on_date, p.transport, p.number, p.places, p.audience, p.join_by, p.women_only, p.cost,
       ${CITY} city, case when p.inside or p.kind = 'outing' then p.at_time else '' end at_time, ${PART} part, case when p.inside then p.meet else '' end meet,
       case when s.suspended then 'closed' else p.status end status, (select ${PERSON} from users where id = p.created_by and suspended = 0) starter,
       (select json_group_array(${PERSON}) from (select u.* ${joined} and u.id != p.created_by and ${notBlockedSql("u.id", String(me))}
          and (p.inside or u.id = ${me} or ${connectedSql("u.id", String(me))}) order by m.created_at, u.id)) people,
       (select count(*) ${joined}) count, (select count(*) ${joined} and u.id != p.created_by) joiners,
       (select count(*) ${joined} and exists (select 1 from blocks b where b.user_id = ${me} and b.blocked_id = u.id)) avoid,
       (select m.status from plan_members m where m.plan_id = p.id and m.user_id = ${me}) my,
       case when p.created_by = ${me} then (select count(*) ${joined.replace("m.status = 'in'", "m.status = 'asked'")}) else 0 end waiting
     from (select p.*, ${memberSql(me, "'in'")} inside from plans p where ${planSeenSql(v)}) p join users s on s.id = p.created_by where ${where} limit 100`, ...args)
    .map(({ my, joiners, ...p }) => {
      const starter: Person | null = JSON.parse(p.starter);
      return { ...p, starter, people: JSON.parse(p.people), left: p.places === null ? null : Math.max(p.places - joiners, 0), mine: starter?.id === me ? "starter" : my === "in" || my === "asked" ? my : null };
    });
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
export type JourneyFilter = { city?: string; type?: Direction; date?: string };
/** Journeys still to come, by date. `city` matches the home end; `date` also takes the day before and after. */
export function journeys(db: DB, v: Viewer | null, { city = "", type, date }: JourneyFilter = {}): PlanRow[] {
  const where = ["p.kind = 'journey' and p.status = 'open' and p.on_date >= ?"], args: SQLInputValue[] = [todayIST()];
  if (tidy(city)) { where.push(`${CITY} like ? escape '\\'`); args.push(contains(placeName(city))); }
  if (type) { where.push("p.type = ?"); args.push(type); }
  if (date) { where.push("p.on_date between ? and ?"); args.push(addDays(date, -1), addDays(date, 1)); }
  return rows(db, v, `${where.join(" and ")} order by p.on_date, p.at_time, p.id`, args);
}
export const outings = (db: DB, v: Viewer | null): PlanRow[] =>
  rows(db, v, "p.kind = 'outing' and p.status = 'open' and p.on_date >= ? order by p.on_date, p.at_time, p.id", [todayIST()]);
/** Open journeys and outings by title, place or note. Never by the exact time, train or meeting point, which only people who are in may know. */
export const findPlans = (db: DB, v: Viewer | null, q: string, limit = 6): PlanRow[] => {
  const like = contains(tidy(q));
  return rows(db, v, `p.status = 'open' and p.on_date >= ? and (p.title like ? escape '\\' or p.from_place like ? escape '\\' or p.to_place like ? escape '\\' or p.about like ? escape '\\')
    order by p.on_date, p.at_time, p.id`, [todayIST(), like, like, like, like]).slice(0, limit);
};
/** Plans I started, joined or asked to join, from today on. */
export const myPlans = (db: DB, v: Viewer, kind: Plan["kind"]): PlanRow[] =>
  isVerified(v) ? rows(db, v, `p.kind = ? and p.on_date >= ? and ${memberSql(v.user.id, "'in','asked'")} order by p.on_date, p.at_time, p.id`, [kind, todayIST()]) : [];
/** One plan, or null when it does not exist, was cancelled, or is not for this person. */
export const getPlan = (db: DB, v: Viewer | null, id: number, kind?: Plan["kind"]): PlanRow | null =>
  Number.isSafeInteger(id) ? rows(db, v, "p.id = ? and (? is null or p.kind = ?)", [id, kind ?? null, kind ?? null])[0] ?? null : null;

/** How many other people travel between the college and this city around a date, in plans this person can see. */
export function goingAround(db: DB, v: Viewer | null, { city, type, date, except = 0 }: { city: string; type: Direction; date: string; except?: number }): number {
  if (!isVerified(v) || !tidy(city)) return 0;
  const me = v.user.id;
  return one<{ n: number }>(db, `select count(distinct m.user_id) n from plans p join plan_members m on m.plan_id = p.id and m.status = 'in' join users u on u.id = m.user_id
    where p.kind = 'journey' and p.type = ? and p.on_date between ? and ? and p.id != ? and ${CITY} = ? collate nocase and m.user_id != ${me} and ${notBlockedSql("m.user_id", String(me))} and ${TAKES_PART} and ${planSeenSql(v)}`,
  type, addDays(date, -1), addDays(date, 1), except, placeName(city))!.n;
}

export const isOver = (p: Pick<PlanRow, "on_date">) => p.on_date < todayIST();
export const canTakeMore = (p: Pick<PlanRow, "status" | "on_date" | "left">) => p.status === "open" && !isOver(p) && p.left !== 0;
const linkTo = (p: Pick<Plan, "id" | "kind">) => `/${p.kind === "journey" ? "journeys" : "outings"}/${p.id}`;

/** The trip in words for a parent, about the person who shares it. Never uses the note, the title or the meeting point, because others may be named there. */
export function parentText(v: Viewer, p: PlanRow): string {
  const when = `on ${longDate(p.on_date)}${p.at_time ? `, around ${clock(`${p.on_date}T${p.at_time}`)}` : ""}`;
  return p.kind === "journey"
    ? `${v.user.name}'s trip: ${p.from_place} to ${p.to_place} ${when}, by ${TRANSPORT[p.transport as keyof typeof TRANSPORT].toLowerCase()}${p.number ? ` (${p.number})` : ""}. I will message you when I leave and when I reach.`
    : `${v.user.name} is going out: ${OUTINGS[p.type as OutingType].toLowerCase()}, ${p.to_place}, ${when}. I will message you when I am back.`;
}

// Starting and changing

const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`).default("");
const Common = z.object({
  on_date: z.iso.date("Choose the date."),
  at_time: z.union([z.literal(""), z.iso.time({ precision: -1 })], "Enter the time like 6:30 pm, or leave it empty.").default(""),
  places: z.string().trim().default("").refine(s => s === "" || (/^\d+$/.test(s) && +s >= 1 && +s <= 40), "Enter how many more people can come, from 1 to 40, or leave it empty.").transform(s => (s ? Number(s) : null)),
  about: text(500, "the note"), meet: text(200, "the meeting point"),
});
const Journey = Common.extend({ transport: z.enum(Object.keys(TRANSPORT) as (keyof typeof TRANSPORT)[], "Choose how you travel."), number: text(60, "the train name or number") });
const Outing = Common.extend({
  title: z.string("Give your outing a title.").transform(tidy).pipe(z.string().min(5, "Give your outing a title of at least 5 letters.").max(80, "Keep the title under 80 characters.")),
  to_place: z.string("Say where you are going.").transform(tidy).pipe(z.string().min(2, "Say where you are going.").max(80, "Keep the place under 80 characters.")),
  cost: text(60, "the cost"),
});
const Sharing = {
  audience: z.enum(["everyone", "connections", "circle"], "Choose who can see this."), join_by: z.enum(["open", "ask"], "Choose how people join."), women_only: z.string().optional(),
};
const NewJourney = Journey.extend({
  ...Sharing, type: z.enum(["home", "back"], "Choose if you are going home or coming back."),
  city: z.string("Enter the city.").transform(tidy).pipe(z.string().min(2, "Enter the city.").max(90, "Keep the city under 90 characters.").transform(placeName).refine(s => s.toLowerCase() !== COLLEGE_CITY.toLowerCase(), `The college is in ${COLLEGE_CITY}. Enter the other city.`)),
});
const NewOuting = Outing.extend({ ...Sharing, type: z.enum(Object.keys(OUTINGS) as OutingType[], "Choose what kind of outing it is.") });
type Input = FormData | Record<string, unknown>;

function checkDate(day: string) {
  const today = todayIST();
  allow(day >= today, "The date can't be in the past.");
  allow(day <= addDays(today, MAX_DAYS), `Choose a date within the next ${MAX_DAYS} days.`);
}
function checkOpenLimit(db: DB, v: Viewer) {
  const { n } = one<{ n: number }>(db, "select count(*) n from plans where created_by = ? and status = 'open' and on_date >= ?", v.user.id, todayIST())!;
  if (n >= MAX_OPEN) throw new UserError(`You already have ${MAX_OPEN} open plans. Close or cancel one first.`);
}

export function createPlan(db: DB, v: Viewer, kind: Plan["kind"], input: Input): number {
  allow(canStartPlan(v), "The council has to confirm your account before you can share a plan.");
  const d = kind === "journey" ? parse(NewJourney, input) : parse(NewOuting, input);
  allow(!d.women_only || canStartPlan(v, true), "Only women confirmed by the council can share a women-only plan. You can ask for it in Me.");
  checkDate(d.on_date);
  checkOpenLimit(db, v);
  const j = "city" in d ? d : null, o = "title" in d ? d : null;
  const [from, to] = j ? (j.type === "home" ? [COLLEGE_CITY, j.city] : [j.city, COLLEGE_CITY]) : ["", o!.to_place], title = o?.title ?? `${from} to ${to}`;
  const { lastInsertRowid: channel } = run(db, "insert into channels (slug, name, about, kind) values (?, ?, 'Only for people in this plan.', 'plan')", `plan-${randomBytes(8).toString("hex")}`, `${title}, ${shortDate(d.on_date)}`);
  const id = Number(run(db, `insert into plans (kind, type, title, about, from_place, to_place, on_date, at_time, transport, number, places, audience, join_by, women_only, meet, cost, created_by, channel_id)
    values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, kind, d.type, title, d.about, from, to, d.on_date, d.at_time, j?.transport ?? "", j?.number ?? "", d.places, d.audience, d.join_by, d.women_only ? 1 : 0, d.meet, o?.cost ?? "", v.user.id, channel).lastInsertRowid);
  run(db, "insert into plan_members (plan_id, user_id, status) values (?, ?, 'in')", id, v.user.id);
  return id;
}

const Id = z.object({ id: z.coerce.number().int() });
const OnePerson = Id.extend({ person: z.coerce.number().int() });
/** The plan if this person started it. Refuses everyone else, the council too. */
function myPlan(db: DB, v: Viewer, id: number): Plan {
  const p = one<Plan>(db, "select * from plans where id = ? and status != 'removed'", id);
  allow(!!p && ownsPlan(v, p), "Only the person who shared this plan can do this.");
  return p;
}
/** Tells people in the plan, except the one who made the change. */
function tell(db: DB, p: Plan, statuses: string, message: string, link = linkTo(p)) {
  for (const m of all<{ user_id: number }>(db, `select m.user_id from plan_members m join users u on u.id = m.user_id join plans p on p.id = m.plan_id
    where p.id = ? and m.status in (${statuses}) and m.user_id != p.created_by and ${TAKES_PART}`, p.id)) notify(db, m.user_id, message, link);
}

export function updatePlan(db: DB, v: Viewer, input: Input): string {
  const { id } = parse(Id, input), p = myPlan(db, v, id);
  allow(!isOver(p), "This plan is over, so it can't be changed.");
  const d = p.kind === "journey" ? parse(Journey, input) : parse(Outing, input), o = "title" in d ? d : null;
  checkDate(d.on_date);
  const joined = getPlan(db, v, id)!.count - 1;
  allow(d.places === null || d.places >= joined, `${plural(joined, "person is", "people are")} already in. Enter at least ${joined}.`);
  const title = o?.title ?? p.title, to = o?.to_place ?? p.to_place;
  run(db, "update plans set title = ?, to_place = ?, on_date = ?, at_time = ?, places = ?, about = ?, meet = ?, transport = ?, number = ?, cost = ? where id = ?",
    title, to, d.on_date, d.at_time, d.places, d.about, d.meet, "transport" in d ? d.transport : "", "transport" in d ? d.number : "", o?.cost ?? "", id);
  run(db, "update channels set name = ? where id = ?", `${title}, ${shortDate(d.on_date)}`, p.channel_id);
  if (d.on_date !== p.on_date || d.at_time !== p.at_time || d.meet !== p.meet || to !== p.to_place || ("number" in d && (d.number !== p.number || d.transport !== p.transport)))
    tell(db, p, "'in'", `“${title}” has new details. Check the date, time and meeting point.`);
  return "Changes saved.";
}

export function setPlanOpen(db: DB, v: Viewer, form: FormData): string {
  const { id, open } = parse(Id.extend({ open: z.enum(["0", "1"]) }), form), p = myPlan(db, v, id);
  if ((p.status === "open") === (open === "1")) throw new UserError(open === "1" ? "This plan is already open." : "This plan is already closed.");
  if (open === "1") { allow(!isOver(p), "This plan is over. Share a new one instead."); checkOpenLimit(db, v); }
  run(db, "update plans set status = ? where id = ?", open === "1" ? "open" : "closed", id);
  if (open === "0") tell(db, p, "'asked'", `“${p.title}” is not taking more people.`);
  return open === "1" ? "People can join again." : "Closed. No one else can join, and your chat stays open.";
}

export function cancelPlan(db: DB, v: Viewer, form: FormData): string {
  const p = myPlan(db, v, parse(Id, form).id);
  removePlan(db, p, `${v.user.name} cancelled “${p.title}” on ${longDate(p.on_date)}.`);
  audit(db, v.user.id, "Cancelled plan", `plan ${p.id}`);
  return "Cancelled. Everyone in it has been told.";
}
function removePlan(db: DB, p: Plan, message: string) {
  if (!isOver(p)) tell(db, p, "'in','asked'", message, p.kind === "journey" ? "/journeys" : "/outings");
  run(db, "update plans set status = 'removed' where id = ?", p.id);
}
/** For a deleted account: its plans go, and the people in them are told. */
export function cancelAllPlans(db: DB, userId: number) {
  for (const p of all<Plan>(db, "select * from plans where created_by = ? and status != 'removed'", userId)) removePlan(db, p, `“${p.title}” on ${longDate(p.on_date)} is cancelled.`);
  // Where someone travels, and when, goes with their account.
  run(db, "update channels set name = 'Closed plan' where id in (select channel_id from plans where created_by = ?)", userId);
  run(db, "update plans set title = '', about = '', from_place = '', to_place = '', on_date = '', at_time = '', transport = '', number = '', meet = '', cost = '' where created_by = ?", userId);
}
/** The council takes a reported plan down. Its own rule is checked in flags.ts. */
export function takeDownPlan(db: DB, id: number) {
  const p = one<Plan>(db, "select * from plans where id = ? and status != 'removed'", id);
  if (p) removePlan(db, p, `“${p.title}” on ${longDate(p.on_date)} was taken down by the student council.`);
}

// Joining and leaving

/** Why this person cannot join, or null when they can. */
export function whyCannotJoin(db: DB, v: Viewer | null, p: PlanRow): string | null {
  if (!isVerified(v)) return "The council has to confirm your account before you can join.";
  const place = one<Pick<PlanMember, "status">>(db, "select status from plan_members where plan_id = ? and user_id = ?", p.id, v.user.id)?.status;
  if (place === "in") return "You are already in.";
  if (place === "asked") return "You have already asked. Wait for an answer.";
  if (place === "declined") return "You can't join this plan again.";
  if (isOver(p)) return "This plan is over.";
  if (p.status !== "open") return "This plan is not taking more people.";
  if (p.left === 0) return "This plan is full.";
  // Someone in it has blocked this person, and must not meet them by surprise.
  if (one(db, "select 1 from plan_members m join blocks b on b.user_id = m.user_id and b.blocked_id = ? where m.plan_id = ? and m.status = 'in'", v.user.id, p.id)) return "You can't join this plan.";
  return null;
}
/** One unread alert is enough, however often someone joins and leaves. */
function tellStarter(db: DB, p: PlanRow, message: string) {
  const link = linkTo(p);
  if (p.starter && !one(db, "select 1 from notifications where user_id = ? and text = ? and link = ? and read = 0", p.starter.id, message, link)) notify(db, p.starter.id, message, link);
}

/** Joins at once when the plan is open to all, or sends a request. */
export function joinPlan(db: DB, v: Viewer, form: FormData): string {
  const { id, note } = parse(Id.extend({ note: text(300, "your note") }), form), p = getPlan(db, v, id);
  if (!p) throw new UserError("This plan is no longer here.");
  const why = whyCannotJoin(db, v, p), ask = p.join_by === "ask";
  if (why) throw new UserError(why);
  run(db, `insert into plan_members (plan_id, user_id, status, note) values (?, ?, ?, ?)
    on conflict do update set status = excluded.status, note = excluded.note, created_at = datetime('now')`, id, v.user.id, ask ? "asked" : "in", ask ? note : "");
  tellStarter(db, p, ask ? `${v.user.name} wants to join “${p.title}”.` : `${v.user.name} joined “${p.title}”.`);
  return ask ? `Request sent to ${p.starter!.name}.` : "You are in. Say hello in the chat.";
}

/** Takes back my own request, or takes me out. */
export function leavePlan(db: DB, v: Viewer, form: FormData): string {
  const p = getPlan(db, v, parse(Id, form).id);
  allow(!!p && p.mine !== null, "You are not in this plan.");
  if (p.mine === "starter") throw new UserError("You shared this plan, so you can't leave it. Cancel it instead.");
  run(db, "update plan_members set status = 'left', note = '' where plan_id = ? and user_id = ?", p.id, v.user.id);
  if (p.mine === "asked") return "Request taken back.";
  tellStarter(db, p, `${v.user.name} left “${p.title}”.`);
  return "You left. The others have been told.";
}

export type Ask = Person & { note: string };
/** Requests with their notes, only for the person who shared the plan. */
export function planAsks(db: DB, v: Viewer | null, id: number): Ask[] {
  return getPlan(db, v, id)?.mine !== "starter" ? [] : all<Ask>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, m.note from plan_members m join users u on u.id = m.user_id join plans p on p.id = m.plan_id
    where p.id = ? and m.status = 'asked' and ${TAKES_PART} order by m.created_at, u.id`, id);
}

export function answerPlanAsk(db: DB, v: Viewer, form: FormData): string {
  const { id, person, answer } = parse(OnePerson.extend({ answer: z.enum(["accept", "decline"]) }), form), p = myPlan(db, v, id);
  const who = planAsks(db, v, id).find(a => a.id === person);
  if (!who) throw new UserError("This request is no longer waiting.");
  if (answer === "accept") {
    allow(!isOver(p), "This plan is over.");
    allow(getPlan(db, v, id)!.left !== 0, "This plan is full. Add places first if you want to take another person.");
  }
  run(db, "update plan_members set status = ?, note = '', created_at = datetime('now') where plan_id = ? and user_id = ?", answer === "accept" ? "in" : "declined", id, person);
  notify(db, person, answer === "accept" ? `You are in “${p.title}”.` : `Your request to join “${p.title}” was not accepted.`, linkTo(p));
  if (answer === "decline") return `Request from ${who.name} declined.`;
  audit(db, v.user.id, "Added to plan", `plan ${id}`, `user ${person}`);
  return `${who.name} is in.`;
}

export function removeFromPlan(db: DB, v: Viewer, form: FormData): string {
  const { id, person } = parse(OnePerson, form), p = myPlan(db, v, id);
  allow(person !== v.user.id, "You shared this plan, so you can't leave it. Cancel it instead.");
  if (!run(db, "update plan_members set status = 'declined' where plan_id = ? and user_id = ? and status = 'in'", id, person).changes) throw new UserError("This person is not in your plan.");
  audit(db, v.user.id, "Removed from plan", `plan ${id}`, `user ${person}`);
  notify(db, person, `You were removed from “${p.title}”.`, p.kind === "journey" ? "/journeys" : "/outings");
  return "Removed from your plan.";
}

/** The plan's own chat, for people who are in. */
export const planChat = (db: DB, p: PlanRow): string | null => p.mine === "starter" || p.mine === "in"
  ? one<{ slug: string }>(db, "select c.slug from plans p join channels c on c.id = p.channel_id where p.id = ?", p.id)!.slug : null;

/** For profiles: this person started or joined a plan, or asked to join mine, so I have already seen their name. */
export const metInPlan = (db: DB, v: Viewer, id: number): boolean => isVerified(v) && !!one(db, `select 1 from plans p where ${planSeenSql(v)} and (p.created_by = ${v.user.id} or ${memberSql(v.user.id, "'in'")} or p.created_by = ?1)
  and exists (select 1 from plan_members m join users u on u.id = m.user_id where m.plan_id = p.id and m.user_id = ?1 and (m.status = 'in' or (m.status = 'asked' and p.created_by = ${v.user.id})) and ${TAKES_PART})`, id);
