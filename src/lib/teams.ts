import { randomBytes } from "node:crypto";
import type { SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, notify, one, run, type DB, type Team, type TeamMember } from "./db";
import { addDays, clock, nowIST, plural, todayIST } from "./format";
import type { Person } from "./people";
import { canStartTeam, isVerified, ownsTeam, type Viewer } from "./permissions";
import { contains } from "./study";

export const TEAM_KINDS = ["Hackathon", "Project", "Study", "Sports", "Event", "Other"] as const;
const MAX_OPEN = 3;
export const MAX_DAYS = 90;

export type TeamRow = Pick<Team, "id" | "title" | "kind" | "places" | "closes_on" | "status"> & {
  /** Empty for people without a confirmed account, like `skills`, `starter` and `people`. It may hold a name or a number. */
  about: string;
  skills: string[];
  left: number;
  starter: Person | null;
  /** Everyone who joined, without the starter. */
  people: Person[];
  mine: "starter" | "in" | "asked" | null;
  /** Requests waiting for an answer. Always 0 for a team that someone else started. */
  waiting: number;
};

/** SQL for "one of these two people blocked the other". */
const blocked = (a: string, b: string) => `exists (select 1 from blocks b where (b.user_id = ${a} and b.blocked_id = ${b}) or (b.user_id = ${b} and b.blocked_id = ${a}))`;

const PERSON = "json_object('id', id, 'name', name, 'kind', kind, 'year', year, 'branch', branch, 'passout_year', passout_year)";

function rows(db: DB, v: Viewer | null, where: string, args: SQLInputValue[], limit = 100): TeamRow[] {
  const open = isVerified(v), me = open ? v.user.id : null;
  // Someone who blocked me, or whom I blocked, stays out of my sight, unless we are in the same team already.
  const gone = new Set(all<{ id: number }>(db, "select blocked_id id from blocks where user_id = ?1 union select user_id from blocks where blocked_id = ?1", me).map(b => b.id));
  // A team whose starter is suspended or gone takes nobody, because nobody can answer.
  return all<Omit<TeamRow, "left" | "starter" | "people" | "mine" | "skills"> & { skills: string; starter: string; people: string; my: string | null }>(db,
    `select t.id, t.title, t.about, t.skills, t.kind, t.places, t.closes_on, case when s.suspended then 'closed' else t.status end status,
       (select ${PERSON} from users where id = t.created_by) starter,
       (select json_group_array(${PERSON}) from (select u.* from team_members m join users u on u.id = m.user_id
          where m.team_id = t.id and m.status = 'in' and u.id != t.created_by and u.suspended = 0 order by m.created_at, u.id)) people,
       (select m.status from team_members m where m.team_id = t.id and m.user_id = ?) my,
       (select count(*) from team_members m join users u on u.id = m.user_id where t.created_by = ? and m.team_id = t.id and m.status = 'asked'
          and u.suspended = 0 and not ${blocked("m.user_id", "t.created_by")}) waiting
     from teams t join users s on s.id = t.created_by where t.status != 'removed'
       and (not ${blocked("t.created_by", "?")} or exists (select 1 from team_members m where m.team_id = t.id and m.user_id = ? and m.status in ('in', 'asked'))) and ${where} limit ?`, me, me, me, me, me, ...args, limit)
    .map(({ my, ...t }) => {
      const starter: Person = JSON.parse(t.starter), people: Person[] = JSON.parse(t.people);
      const mine = starter.id === me ? "starter" : my === "in" || my === "asked" ? my : null;
      return {
        ...t, left: Math.max(t.places - people.length, 0),
        about: open ? t.about : "", skills: open ? JSON.parse(t.skills) : [], starter: open ? starter : null, people: !open ? [] : mine === "starter" || mine === "in" ? people : people.filter(p => !gone.has(p.id)), mine,
      };
    });
}

/** Teams that look for people today, newest first. Anyone may call this; who is behind a team shows only to confirmed people. */
export function openTeams(db: DB, v: Viewer | null, { kind, q, limit }: { kind?: string; q?: string; limit?: number } = {}): TeamRow[] {
  const where = ["t.status = 'open' and s.suspended = 0 and t.closes_on >= ?"], args: SQLInputValue[] = [todayIST()];
  if (kind) { where.push("t.kind = ?"); args.push(kind); }
  if (q?.trim()) {
    const like = contains(q.trim());
    // The details are hidden from people without a confirmed account, so a search must not reveal them either.
    where.push("(t.title like ? escape '\\' or (? and (t.about like ? escape '\\' or exists (select 1 from json_each(t.skills) k where k.value like ? escape '\\'))))"); args.push(like, isVerified(v) ? 1 : 0, like, like);
  }
  return rows(db, v, `${where.join(" and ")} order by t.id desc`, args, limit);
}

/** Teams I started or joined: those still looking first, then the newest. */
export const myTeams = (db: DB, v: Viewer): TeamRow[] => !isVerified(v) ? [] : rows(db, v,
  `(t.created_by = ? or exists (select 1 from team_members m where m.team_id = t.id and m.user_id = ? and m.status = 'in'))
   order by t.status = 'open' and t.closes_on >= ? desc, t.id desc`, [v.user.id, v.user.id, todayIST()]);
/** Teams I asked to join and that have not answered yet. */
export const askedTeams = (db: DB, v: Viewer): TeamRow[] => !isVerified(v) ? [] : rows(db, v,
  "s.suspended = 0 and exists (select 1 from team_members m where m.team_id = t.id and m.user_id = ? and m.status = 'asked') order by t.id desc", [v.user.id]);

/** One team, or null when it does not exist or was removed. */
export const getTeam = (db: DB, v: Viewer | null, id: number): TeamRow | null =>
  Number.isSafeInteger(id) ? rows(db, v, "t.id = ?", [id])[0] ?? null : null;

export const isLooking = (t: Pick<TeamRow, "status" | "closes_on" | "left">) => t.status === "open" && t.closes_on >= todayIST() && t.left > 0;

const teamById = (db: DB, id: number) => one<Team>(db, "select * from teams where id = ? and status != 'removed'", id);
const placeOf = (db: DB, teamId: number, userId: number) =>
  one<Pick<TeamMember, "status">>(db, "select status from team_members where team_id = ? and user_id = ?", teamId, userId)?.status;
const linkTo = (t: Pick<Team, "id">) => `/team-up/${t.id}`;
const Id = z.object({ id: z.coerce.number().int() });
const OnePerson = Id.extend({ person: z.coerce.number().int() });

// Starting, changing and closing

const MAX_SKILLS = 6;

const NewTeam = z.object({
  title: z.string("Give your team a title.").trim().min(5, "Give your team a title of at least 5 letters.").max(80, "Keep the title under 80 characters."),
  about: z.string("Say what it is about.").trim().min(20, "Say what it is about and who you need, in at least 20 letters.").max(1000, "Keep the details under 1000 characters."),
  kind: z.enum(TEAM_KINDS, "Choose what kind of team it is."),
  places: z.coerce.number("Enter how many people you need.").int("Enter how many people you need.").min(1, "Enter how many people you need, at least 1.").max(20, "A team can take up to 20 more people."),
  closes_on: z.iso.date("Choose the last date to join."),
  /** Typed with commas between them. */
  skills: z.string().default("").transform(s => [...new Map(s.split(",").map(k => k.replace(/\s+/g, " ").trim()).filter(Boolean).map(k => [k.toLowerCase(), k])).values()])
    .refine(k => k.length <= MAX_SKILLS, `Name up to ${MAX_SKILLS} skills.`).refine(k => k.every(x => x.length <= 30), "Keep each skill under 30 characters, with a comma between them."),
});
function checkDate(day: string) {
  allow(day >= todayIST(), "The last date can't be in the past.");
  allow(day <= addDays(todayIST(), MAX_DAYS), `Choose a last date within the next ${MAX_DAYS} days.`);
}

function checkOpenLimit(db: DB, v: Viewer) {
  const { n } = one<{ n: number }>(db, "select count(*) n from teams where created_by = ? and status = 'open' and closes_on >= ?", v.user.id, todayIST())!;
  if (n >= MAX_OPEN) throw new UserError(`You already have ${MAX_OPEN} open teams. Close one first.`);
}

export function createTeam(db: DB, v: Viewer, input: FormData | Record<string, unknown>): number {
  allow(canStartTeam(v), "The council has to confirm your account before you can start a team.");
  const d = parse(NewTeam, input);
  checkDate(d.closes_on);
  checkOpenLimit(db, v);
  const { lastInsertRowid: channel } = run(db, "insert into channels (slug, name, about, kind) values (?, ?, 'Group chat of this team.', 'group')", `group-${randomBytes(8).toString("hex")}`, d.title);
  const id = Number(run(db, "insert into teams (title, about, kind, places, closes_on, skills, created_by, channel_id) values (?,?,?,?,?,?,?,?)",
    d.title, d.about, d.kind, d.places, d.closes_on, JSON.stringify(d.skills), v.user.id, channel).lastInsertRowid);
  run(db, "insert into team_members (team_id, user_id, status) values (?, ?, 'in')", id, v.user.id);
  audit(db, v.user.id, "Started team", `team ${id}`, d.title);
  return id;
}

const Match = z.object({
  game: z.string("Say which game it is.").trim().min(2, "Say which game it is.").max(30, "Keep the game under 30 characters."),
  places: z.coerce.number("Enter how many players you need.").int("Enter how many players you need.").min(1, "Enter how many players you need, at least 1.").max(20, "You can ask for up to 20 players."),
  time: z.iso.time({ precision: -1, error: "Choose the time of the match." }),
  place: z.string("Say where you play.").trim().min(2, "Say where you play.").max(80, "Keep the place under 80 characters."),
});
/** Players for a match today, in four answers. */
export function needPlayersToday(db: DB, v: Viewer, input: FormData | Record<string, unknown>): number {
  allow(canStartTeam(v), "The council has to confirm your account before you can start a team.");
  const d = parse(Match, input), at = `${todayIST()}T${d.time}`;
  allow(at > nowIST(), "That time has already passed today.");
  return createTeam(db, v, { title: `${plural(d.places, "player")} for ${d.game} today`, about: `${d.game} at ${clock(at)} today. Place: ${d.place}`, kind: "Sports", places: d.places, closes_on: todayIST() });
}

/** The team if this person started it. Refuses everyone else, the council too. */
function myTeam(db: DB, v: Viewer, id: number): Team {
  const t = teamById(db, id);
  allow(!!t && ownsTeam(v, t), "Only the person who started this team can do this.");
  return t;
}
const placesIn = (db: DB, v: Viewer, t: Team) => getTeam(db, v, t.id)!.left;

export function updateTeam(db: DB, v: Viewer, input: FormData | Record<string, unknown>): string {
  const { id } = parse(Id, input), t = myTeam(db, v, id), d = parse(NewTeam, input);
  if (d.closes_on !== t.closes_on) checkDate(d.closes_on);
  const joined = t.places - placesIn(db, v, t);
  allow(d.places >= joined, `${plural(joined, "person has", "people have")} already joined. Enter at least ${joined}.`);
  run(db, "update teams set title = ?, about = ?, kind = ?, places = ?, closes_on = ?, skills = ? where id = ?", d.title, d.about, d.kind, d.places, d.closes_on, JSON.stringify(d.skills), id);
  run(db, "update channels set name = ? where id = ?", d.title, t.channel_id);
  if (t.status !== "open" || d.places > joined) return "Changes saved.";
  run(db, "update teams set status = 'closed' where id = ?", id);
  tellWaiting(db, t, `“${d.title}” is full now.`);
  return "Changes saved. Your team is full, so it is closed now.";
}

export function setTeamOpen(db: DB, v: Viewer, form: FormData): string {
  const { id, open } = parse(Id.extend({ open: z.enum(["0", "1"]) }), form), t = myTeam(db, v, id);
  if (open === "1") {
    if (t.status === "open") throw new UserError("This team is already open.");
    allow(t.closes_on >= todayIST(), "The last date has passed. Start a new team instead.");
    allow(placesIn(db, v, t) > 0, "Your team is full.");
    checkOpenLimit(db, v);
  } else if (t.status === "closed") throw new UserError("This team is already closed.");
  run(db, "update teams set status = ? where id = ?", open === "1" ? "open" : "closed", id);
  audit(db, v.user.id, open === "1" ? "Opened team again" : "Closed team", `team ${id}`, t.title);
  if (open === "0") tellWaiting(db, t, `“${t.title}” is not looking for people any more.`);
  return open === "1" ? "Your team is open again." : "Team closed. Your group chat stays open.";
}
function tellWaiting(db: DB, t: Team, text: string) {
  for (const m of all<{ user_id: number }>(db, "select user_id from team_members where team_id = ? and status = 'asked'", t.id)) notify(db, m.user_id, text, linkTo(t));
}

// Joining and leaving

/** Why this person cannot ask to join, or null when they can. */
export function whyCannotAsk(db: DB, v: Viewer | null, t: TeamRow): string | null {
  if (!v) return "Sign in to join a team.";
  if (!isVerified(v)) return "The council has to confirm your account before you can join a team.";
  const place = placeOf(db, t.id, v.user.id);
  if (place === "in") return "You are already in this team.";
  if (place === "asked") return "You have already asked. Wait for an answer.";
  if (place === "declined") return "You can't ask to join this team again.";
  if (!isLooking(t)) return "This team is not looking for people right now.";
  if (one(db, `select 1 where ${blocked("?1", "?2")}`, v.user.id, t.starter!.id)) return "You can't ask to join this team.";
  return null;
}

export function askToJoin(db: DB, v: Viewer, form: FormData): string {
  const { id, note } = parse(Id.extend({ note: z.string().trim().max(300, "Keep your note under 300 characters.").default("") }), form);
  const t = getTeam(db, v, id);
  if (!t) throw new UserError("This team no longer exists.");
  const why = whyCannotAsk(db, v, t);
  if (why) throw new UserError(why);
  run(db, `insert into team_members (team_id, user_id, status, note) values (?, ?, 'asked', ?)
    on conflict do update set status = 'asked', note = excluded.note, created_at = datetime('now')`, id, v.user.id, note);
  // Asking, taking it back and asking again must not fill the starter's alerts.
  const text = `${v.user.name} wants to join “${t.title}”.`;
  if (!one(db, "select 1 from notifications where user_id = ? and text = ? and link = ? and read = 0", t.starter!.id, text, linkTo(t))) notify(db, t.starter!.id, text, linkTo(t));
  return `Request sent to ${t.starter!.name}.`;
}

/** Takes back my own request, or takes me out of the team. */
export function leaveTeam(db: DB, v: Viewer, form: FormData): string {
  const { id } = parse(Id, form), t = teamById(db, id), place = placeOf(db, id, v.user.id);
  allow(isVerified(v) && !!t && (place === "in" || place === "asked"), "You are not in this team.");
  if (ownsTeam(v, t)) throw new UserError("You started this team, so you can't leave it. Close it instead.");
  run(db, "update team_members set status = 'left', note = '' where team_id = ? and user_id = ?", id, v.user.id);
  if (place === "asked") return "Request taken back.";
  notify(db, t.created_by, `${v.user.name} left “${t.title}”.`, linkTo(t));
  return "You left the team.";
}

export type Ask = Person & { note: string };
/** Requests with their notes. Only the starter may see them, not even the council. */
export function teamAsks(db: DB, v: Viewer | null, id: number): Ask[] {
  const t = teamById(db, id);
  return !t || !ownsTeam(v, t) ? [] : all<Ask>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, m.note from team_members m join users u on u.id = m.user_id
    where m.team_id = ?1 and m.status = 'asked' and u.suspended = 0 and not ${blocked("m.user_id", "?2")} order by m.created_at, u.id`, id, v!.user.id);
}

export function answerAsk(db: DB, v: Viewer, form: FormData): string {
  const { id, person, answer } = parse(OnePerson.extend({ answer: z.enum(["accept", "decline"]) }), form), t = myTeam(db, v, id);
  const p = teamAsks(db, v, id).find(a => a.id === person);
  if (!p) throw new UserError("This request is no longer waiting.");
  if (answer === "decline") {
    run(db, "update team_members set status = 'declined', note = '' where team_id = ? and user_id = ?", id, person);
    notify(db, person, `Your request to join “${t.title}” was not accepted.`, linkTo(t));
    return `Request from ${p.name} declined.`;
  }
  const left = placesIn(db, v, t);
  allow(left > 0, "Your team is full. Remove someone first if you want to take another person.");
  run(db, "update team_members set status = 'in', note = '', created_at = datetime('now') where team_id = ? and user_id = ?", id, person);
  audit(db, v.user.id, "Added to team", `team ${id}`, `user ${person}`);
  notify(db, person, `${v.user.name} accepted you. You are in “${t.title}”.`, linkTo(t));
  if (left > 1) return `${p.name} is in your team now.`;
  run(db, "update teams set status = 'closed' where id = ?", id);
  tellWaiting(db, t, `“${t.title}” is full now.`);
  return `${p.name} is in. Your team is full, so it is closed now.`;
}

export function removeFromTeam(db: DB, v: Viewer, form: FormData): string {
  const { id, person } = parse(OnePerson, form), t = myTeam(db, v, id);
  allow(person !== v.user.id, "You started this team, so you can't leave it. Close it instead.");
  if (placeOf(db, id, person) !== "in") throw new UserError("This person is not in your team.");
  run(db, "update team_members set status = 'declined' where team_id = ? and user_id = ?", id, person);
  audit(db, v.user.id, "Removed from team", `team ${id}`, `user ${person}`);
  notify(db, person, `You were removed from “${t.title}”.`, linkTo(t));
  return "Removed from your team.";
}

/** The group chat, for people in the team only. */
export const teamChat = (db: DB, v: Viewer | null, id: number): string | null => !isVerified(v) ? null : one<{ slug: string }>(db,
  "select c.slug from teams t join channels c on c.id = t.channel_id join team_members m on m.team_id = t.id where t.id = ? and t.status != 'removed' and m.user_id = ? and m.status = 'in'", id, v.user.id)?.slug ?? null;

/** For profiles: this person is in a team, or asked to join one that I started, so I have already seen their name. */
export const metInTeam = (db: DB, v: Viewer, id: number): boolean => !!one(db, `select 1 from team_members m join teams t on t.id = m.team_id
  where m.user_id = ? and t.status != 'removed' and (m.status = 'in' or (m.status = 'asked' and t.created_by = ?))`, id, v.user.id);
