import { randomBytes } from "node:crypto";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { AUDIENCES, connectedSql, detailSql, notBlockedSql, PRIVATE_DETAILS, privacyOf, visibleSql, type Audience, type Detail } from "./audience";
import { ACTIVE } from "./chat";
import { all, audit, DELETED, notify, one, run, type Application, type Channel, type DB, type Talk, type User } from "./db";
import { todayIST } from "./format";
import { ALUMNI_BRANCHES, BRANCHES, INTERESTS, yearsOf } from "./options";
import { placeName } from "./places";
import { canUseChannel, canVerifyPeople, isCouncil, isVerified, type Viewer } from "./permissions";
import { contains } from "./study";
import { auditionPhotosOf } from "./auditions";
import { metInListing } from "./listings";
import { metInPlacement } from "./placements";
import { cancelAllPlans, metInPlan } from "./plans";
import { metInTeam } from "./teams";

/** What other people may see. Never add the email or the phone here. */
const PERSON = "u.id, u.name, u.kind, u.year, u.branch, u.passout_year";
export type Person = Pick<User, "id" | "name" | "kind" | "year" | "branch" | "passout_year">;
type ClubLook = { slug: string; name: string; palette: string; texture: string };

// Finding people

export type Found = Person & Pick<User, "headline" | "can_help" | "city"> & { interests: string[]; clubs: string | null; shared: number; same_city: number; same_branch: number };
/** SQL: `me` may see this detail of the person `u`. */
const sees = (detail: Detail, me: number) => visibleSql("u.id", detailSql("u", detail), me);
/** SQL: I let the person `u` see my own city. Two people learn that they share a city only when both show it. */
const MY_CITY = `(select i.city from users i where i.id = @me and i.city != '' and (${detailSql("i", "city")} = 'everyone'
  or (${detailSql("i", "city")} = 'connections' and ${connectedSql("i.id", "u.id")}) or (${detailSql("i", "city")} = 'circle' and exists (select 1 from circle k where k.owner_id = i.id and k.member_id = u.id))))`;
const SAME_CLUBS = `(select count(distinct r.club_id) from roles r join roles mine on mine.club_id = r.club_id and mine.user_id = @me where r.user_id = u.id and ${ACTIVE} and (mine.ends_at is null or datetime(mine.ends_at) > datetime('now')))`;
const SAME_BRANCH = "u.branch = (select i.branch from users i where i.id = @me)";
/** SQL: this person takes requests to connect from me. "same" means my branch or a club we are both in. */
const TAKES_ASKS = `(u.asks_from = 'everyone' or (u.asks_from = 'same' and (${SAME_BRANCH} or ${SAME_CLUBS} > 0)))`;
const foundCols = (me: number) => `${PERSON}, u.headline, u.can_help, case when ${sees("interests", me)} then u.interests else '[]' end interests,
  case when ${sees("city", me)} then u.city else '' end city, ${sees("city", me)} and coalesce(lower(u.city) = lower(${MY_CITY}), 0) same_city, ${SAME_BRANCH} same_branch,
  case when ${sees("clubs", me)} then (select group_concat(name, ', ') from (select distinct c.name from roles r join clubs c on c.id = r.club_id where r.user_id = u.id and ${ACTIVE} and c.status = 'active' order by c.name)) end clubs,
  case when ${sees("clubs", me)} then ${SAME_CLUBS} else 0 end shared`;
/** People who chose to be found, without me and without anyone who blocked me or whom I blocked. */
const OPEN_TO_ME = `u.listed = 1 and u.verified = 1 and u.suspended = 0 and u.id != @me
  and not exists (select 1 from blocks b where (b.user_id = @me and b.blocked_id = u.id) or (b.user_id = u.id and b.blocked_id = @me))`;
type FoundRow = Omit<Found, "interests"> & { interests: string };
const found = (rows: FoundRow[]): Found[] => rows.map(r => ({ ...r, interests: JSON.parse(r.interests) }));
const query = (db: DB, sql: string, params: Record<string, string | number | null>) => (db.prepare(sql).all(params) as FoundRow[]).map(r => ({ ...r }));

export type PeopleFilter = { q?: string; year?: string; branch?: string; interest?: string; help?: boolean; limit?: number };
/** The directory. Every filter is optional. Needs a confirmed account. */
export function findPeople(db: DB, v: Viewer | null, f: PeopleFilter = {}): Found[] {
  if (!isVerified(v)) return [];
  const alumni = f.year === "alumni", year = alumni || !f.year ? null : Number(f.year);
  return found(query(db, `select ${foundCols(v.user.id)} from users u where ${OPEN_TO_ME}
      and (@q = '' or u.name like @like escape '\\' or u.headline like @like escape '\\' or u.can_help like @like escape '\\')
      and (@alumni = 0 or u.kind = 'alumni') and (@year is null or u.year = @year) and (@branch = '' or u.branch = @branch)
      and (@interest = '' or (${sees("interests", v.user.id)} and exists (select 1 from json_each(u.interests) i where i.value = @interest))) and (@help = 0 or u.can_help != '')
    order by shared desc, u.name limit @limit`,
    { me: v.user.id, q: f.q?.trim() ?? "", like: contains(f.q?.trim() ?? ""), alumni: alumni ? 1 : 0, year, branch: f.branch ?? "", interest: f.interest ?? "", help: f.help ? 1 : 0, limit: f.limit ?? 60 }));
}

/** People this person may know, has not talked to yet and may ask: same clubs first, then the same city, shared interests, branch and year. */
export function suggestPeople(db: DB, v: Viewer, limit = 8): Found[] {
  if (!isVerified(v)) return [];
  return found(query(db, `select * from (select x.*, (select count(*) from json_each(x.interests) i where i.value in (select value from json_each(@interests))) common, x.year is @year same_year
      from (select ${foundCols(v.user.id)} from users u where ${OPEN_TO_ME} and ${TAKES_ASKS} and not exists (select 1 from talks t where (t.from_id = @me and t.to_id = u.id) or (t.from_id = u.id and t.to_id = @me))) x)
    where shared + common + same_branch + same_city > 0 order by shared * 4 + same_city * 3 + common * 2 + same_branch * 2 + same_year desc, name limit @limit`,
    { me: v.user.id, interests: v.user.interests, year: v.user.year, limit }));
}

/** People with an open private talk with this person. */
export const myPeople = (db: DB, v: Viewer) => all<Person & Pick<User, "headline"> & { slug: string }>(db,
  `select ${PERSON}, u.headline, c.slug from talks t join channels c on c.id = t.channel_id join users u on u.id = case when t.from_id = ? then t.to_id else t.from_id end
   where t.status = 'accepted' and ? in (t.from_id, t.to_id) and u.suspended = 0 and ${notBlockedSql("t.from_id", "t.to_id")} order by u.name`, v.user.id, v.user.id);

const talkBetween = (db: DB, a: number, b: number) =>
  one<Talk & { slug: string }>(db, "select t.*, c.slug from talks t join channels c on c.id = t.channel_id where (from_id = ? and to_id = ?) or (from_id = ? and to_id = ?)", a, b, b, a);

/**
 * Someone's profile, or null. People who are not in search can still be opened by those who meet them here:
 * in a chat both can use, in a private talk, in a team, or through a post they hold in a club or the council.
 */
export function findPerson(db: DB, v: Viewer | null, id: number): (Person & Pick<User, "bio" | "headline" | "interests" | "can_help" | "city" | "birthday">) | null {
  if (!isVerified(v)) return null;
  // Someone who was blocked still sees the name, so that they can report the person. Everything else is empty for them.
  const me = v.user.id, open = `(u.id = ${me} or ${notBlockedSql("u.id", String(me))})`, part = (d: Detail, col: string = d, none = "''") => `case when ${sees(d, me)} then u.${col} else ${none} end ${col}`;
  const p = one<Person & Pick<User, "bio" | "headline" | "interests" | "can_help" | "city" | "birthday" | "listed">>(db, `select ${PERSON}, ${part("bio")}, ${part("interests", "interests", "'[]'")}, ${part("city")}, ${part("birthday")},
      case when ${open} then u.headline else '' end headline, case when ${open} then u.can_help else '' end can_help, u.listed from users u where u.id = ? and u.verified = 1 and u.suspended = 0`, id);
  if (!p) return null;
  const met = p.listed || p.id === v.user.id || isCouncil(v) || rolesSeenBy(db, v, id).length || talkBetween(db, id, v.user.id) || metInTeam(db, v, id) || metInPlan(db, v, id) || metInListing(db, v, id) || metInPlacement(db, v, id)
    || all<Channel>(db, "select * from channels c where kind not in ('talk','group') and exists (select 1 from messages m where m.channel_id = c.id and m.user_id = ?)", id).some(c => canUseChannel(v, c));
  return met ? p : null;
}

export type ActiveRole = { role: string; title: string | null; slug: string | null; name: string | null; palette: string | null; texture: string | null };
export const activeRoles = (db: DB, userId: number) => all<ActiveRole>(db,
  `select r.role, r.title, c.slug, c.name, c.palette, c.texture from roles r left join clubs c on c.id = r.club_id
   where r.user_id = ? and ${ACTIVE} and (c.id is null or c.status = 'active') order by c.id is not null, c.name`, userId);
/** What a post without a club belongs to, in words. */
export const postOf = (r: { role: string }) => r.role === "class_rep" ? "Class" : r.role === "mess_secretary" || r.role === "mess_member" ? "Hostel" : "Student council";
/** The same, as another person may see it. Someone can hide the clubs they belong to. Posts such as coordinator are public on the club's own page. */
export const rolesSeenBy = (db: DB, v: Viewer, userId: number) =>
  one(db, `select 1 from users u where u.id = ? and ${sees("clubs", v.user.id)}`, userId) ? activeRoles(db, userId) : activeRoles(db, userId).filter(r => r.role !== "member");

// Connections. Two connected people have a private chat ("talk" in the database).

/** How things stand between the viewer and another person. */
export function talkState(db: DB, v: Viewer, id: number) {
  const t = talkBetween(db, v.user.id, id);
  return {
    blocked: !!one(db, "select 1 from blocks where user_id = ? and blocked_id = ?", v.user.id, id),
    slug: t?.slug ?? "",
    takesAsks: takesAsks(db, v, id),
    talk: !t ? "none" as const : t.status === "accepted" ? "open" as const : t.from_id === v.user.id ? (t.status === "pending" ? "asked" as const : "refused" as const)
      : t.status === "pending" ? "asks me" as const : "none" as const,
  };
}

const takesAsks = (db: DB, v: Viewer, id: number) => query(db, `select 1 from users u where u.id = @id and ${TAKES_ASKS}`, { me: v.user.id, id }).length > 0;

export const talkRequests = (db: DB, v: Viewer) => all<Person & { slug: string }>(db,
  `select ${PERSON}, c.slug from talks t join channels c on c.id = t.channel_id join users u on u.id = t.from_id
   where t.to_id = ? and t.status = 'pending' and u.suspended = 0 and ${notBlockedSql("t.from_id", "t.to_id")} order by t.created_at`, v.user.id);

const Id = z.object({ id: z.coerce.number().int() });
const MAX_WAITING = 5;

function openTalk(db: DB, v: Viewer, t: Talk & { slug: string }) {
  run(db, "update talks set status = 'accepted' where channel_id = ?", t.channel_id);
  notify(db, t.from_id, `${v.user.name} connected with you. You can chat now.`, `/chat/${t.slug}`);
  return `You are connected. You can chat now.`;
}

export function requestTalk(db: DB, v: Viewer, form: FormData): string {
  const { id } = parse(Id, form), me = v.user.id;
  const p = findPerson(db, v, id);
  allow(!!p && id !== me, "You can't send a request to this person.");
  allow(!one(db, "select 1 from blocks where user_id = ? and blocked_id = ?", me, id), "You blocked this person. Unblock them first.");
  allow(!one(db, "select 1 from blocks where user_id = ? and blocked_id = ?", id, me), "You can't send a request to this person.");
  const t = talkBetween(db, me, id);
  if (t?.status === "accepted") throw new UserError("You are already connected.");
  if (t?.from_id === me) throw new UserError(t.status === "pending" ? "You have already asked. Wait for an answer." : "You can't ask this person again.");
  if (t?.status === "pending") return openTalk(db, v, t);
  allow(takesAsks(db, v, id), `${p!.name} does not take requests from everyone.`);
  // I said no to them earlier and now ask myself, so their old request goes away.
  if (t) run(db, "delete from channels where id = ?", t.channel_id);
  const { n } = one<{ n: number }>(db, "select count(*) n from talks where from_id = ? and status = 'pending'", me)!;
  if (n >= MAX_WAITING) throw new UserError(`You already have ${MAX_WAITING} requests waiting. Wait for an answer before you ask someone else.`);
  const { lastInsertRowid } = run(db, "insert into channels (slug, name, kind) values (?, 'Private talk', 'talk')", `talk-${randomBytes(8).toString("hex")}`);
  run(db, "insert into talks (channel_id, from_id, to_id) values (?, ?, ?)", lastInsertRowid, me, id);
  notify(db, id, `${v.user.name} wants to connect with you.`, "/people");
  return `Request sent to ${p!.name}.`;
}

export function answerTalk(db: DB, v: Viewer, form: FormData): string {
  const { slug, answer } = parse(z.object({ slug: z.string(), answer: z.enum(["accept", "decline"]) }), form);
  const t = one<Talk & { slug: string }>(db, "select t.*, c.slug from talks t join channels c on c.id = t.channel_id where c.slug = ?", slug);
  allow(isVerified(v) && t?.to_id === v.user.id);
  if (t!.status !== "pending") throw new UserError("You have already answered this request.");
  if (answer === "accept") return openTalk(db, v, t!);
  run(db, "update talks set status = 'declined' where channel_id = ?", t!.channel_id);
  return "Request declined.";
}

// Blocking

export const blockedPeople = (db: DB, v: Viewer) => all<{ id: number; name: string }>(db,
  "select u.id, u.name from blocks b join users u on u.id = b.blocked_id where b.user_id = ? order by u.name", v.user.id);

export function blockPerson(db: DB, v: Viewer, form: FormData): string {
  const { id } = parse(Id, form);
  const p = findPerson(db, v, id);
  allow(!!p && id !== v.user.id, "You can't block this person.");
  run(db, "insert or ignore into blocks (user_id, blocked_id) values (?, ?)", v.user.id, id);
  run(db, "update talks set status = 'declined' where from_id = ? and to_id = ? and status = 'pending'", id, v.user.id);
  run(db, "delete from circle where (owner_id = ?1 and member_id = ?2) or (owner_id = ?2 and member_id = ?1)", v.user.id, id);
  return `You blocked ${p!.name}. You can unblock them in Me.`;
}

export function unblockPerson(db: DB, v: Viewer, form: FormData): string {
  run(db, "delete from blocks where user_id = ? and blocked_id = ?", v.user.id, parse(Id, form).id);
  return "Unblocked.";
}

// My account

export type MyApplication = Pick<Application, "id" | "audition_id" | "role" | "stage" | "slot" | "note_to_applicant" | "created_at"> & { title: string; club: string; slug: string; palette: string; texture: string };
export const myApplications = (db: DB, v: Viewer) => all<MyApplication>(db,
  `select ap.id, ap.audition_id, ap.role, ap.stage, ap.slot, ap.note_to_applicant, ap.created_at, a.title, c.name club, c.slug, c.palette, c.texture
   from applications ap join auditions a on a.id = ap.audition_id join clubs c on c.id = a.club_id where ap.user_id = ? order by ap.updated_at desc`, v.user.id);

export const followedClubs = (db: DB, v: Viewer) => all<ClubLook>(db,
  "select c.slug, c.name, c.palette, c.texture from follows f join clubs c on c.id = f.club_id where f.user_id = ? and c.status = 'active' order by c.name", v.user.id);

const Profile = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "That name is too long."),
  bio: z.string().trim().max(300, "Keep your bio under 300 characters."),
  branch: z.enum(ALUMNI_BRANCHES, "Choose your branch."),
  year: z.enum(["1", "2", "3", "4"], "Choose your year.").optional(),
  headline: z.string().trim().max(60, "Keep your headline under 60 characters.").default(""),
  can_help: z.string().trim().max(200, "Keep this under 200 characters.").default(""),
  interests: z.array(z.enum(INTERESTS)).max(6, "Choose up to 6 interests."),
  listed: z.string().optional(),
});

/** A confirmed student moves up one year, once in each academic year. Anything else goes to the council, because the year opens chats and auditions. */
export function canMoveUp(db: DB, v: Viewer, today = todayIST()): boolean {
  // shortcut: every academic year starts on 1 July, change it when the college shares its calendar.
  const start = `${Number(today.slice(0, 4)) - (today.slice(5) >= "07-01" ? 0 : 1)}-07-01`, u = v.user;
  return u.kind === "student" && !!u.year && u.year < yearsOf(u.branch) && u.created_at < start
    && !one(db, "select 1 from audit_log where target = ? and action in ('Changed own year', 'Corrected branch or year', 'Confirmed account') and created_at >= ?", `user ${u.id}`, start);
}
export const branchLocked = (v: Viewer) => v.user.kind === "student" && !!v.user.verified;

export function updateProfile(db: DB, v: Viewer, form: FormData): string {
  allow(!v.user.suspended, "Your account is suspended. Please speak to the student council.");
  const d = parse(Profile, { ...Object.fromEntries(form), interests: form.getAll("interests") }), student = v.user.kind === "student";
  if (student && !d.year) throw new UserError("Choose your year.");
  const year = student ? Number(d.year) : null;
  // The branch opens its branch and class chats, so nobody can walk into another one after the council has confirmed them.
  if (branchLocked(v) && d.branch !== v.user.branch) throw new UserError("Your branch was confirmed by the student council, so you can't change it here. If it is wrong, ask the council.");
  if (student && d.branch !== v.user.branch && !BRANCHES.includes(d.branch)) throw new UserError("Choose your branch.");
  if (year && year > yearsOf(d.branch)) throw new UserError(`${d.branch} is a 2-year course. Choose first or second year.`);
  // Keeps seniors out of the junior years' chats, which matters most for first years.
  if (year && year < (v.user.year ?? 0)) throw new UserError("You can only move up a year. If your year is wrong, ask the student council.");
  if (branchLocked(v) && year !== v.user.year && !(year === v.user.year! + 1 && canMoveUp(db, v))) throw new UserError("You can move up one year, once after 1 July. If your year is wrong, ask the student council.");
  // Others trust the name, so nobody can take someone else's after the council has checked it.
  if (v.user.verified && d.name !== v.user.name) throw new UserError("Your name was checked by the student council, so you can't change it here. If it is wrong, ask the council.");
  run(db, "update users set name = ?, bio = ?, branch = ?, year = ?, headline = ?, can_help = ?, interests = ?, listed = ? where id = ?",
    d.name, d.bio, d.branch, year, d.headline, d.can_help, JSON.stringify(d.interests), d.listed ? 1 : 0, v.user.id);
  // The year decides which chat and notices open, so the change is on record.
  if (year !== v.user.year) audit(db, v.user.id, "Changed own year", `user ${v.user.id}`, `${v.user.year} to ${year}`);
  return "Profile saved.";
}

// What this person shares, with whom, and corrections the council checks

const NO_DATE = "Choose a day and a month that exist.";
const audience = z.enum(Object.keys(AUDIENCES) as [Audience, ...Audience[]], "Choose who can see this.").optional();
const Details = z.object({
  city: z.string().trim().max(90, "That city name is too long.").regex(/^[\p{L}\p{M} .,()'-]*$/u, "Write only the name of the city.").transform(placeName).optional(),
  day: z.string().optional(), month: z.string().optional(),
  asks_from: z.enum(["everyone", "same", "nobody"], "Choose who can ask.").optional(),
  see_birthday: audience, see_city: audience, see_bio: audience, see_clubs: audience, see_interests: audience,
});

/** Saves only what the form sent, so each group on the page can have its own small form. */
export function updateDetails(db: DB, v: Viewer, form: FormData): string {
  allow(!v.user.suspended, "Your account is suspended. Please speak to the student council.");
  const d = parse(Details, form), u = v.user;
  let { birthday } = u;
  if (d.day !== undefined && d.month !== undefined) {
    birthday = d.day || d.month ? `${d.month.padStart(2, "0")}-${d.day.padStart(2, "0")}` : "";
    // 2024 has a 29 February.
    if (birthday && new Date(`2024-${birthday}T00:00:00Z`).toJSON()?.slice(5, 10) !== birthday) throw new UserError(NO_DATE);
  }
  const privacy = { ...privacyOf(u), ...Object.fromEntries((Object.keys(PRIVATE_DETAILS) as Detail[]).flatMap(k => (d[`see_${k}`] ? [[k, d[`see_${k}`]]] : []))) };
  run(db, "update users set city = ?, birthday = ?, privacy = ?, asks_from = ? where id = ?", d.city ?? u.city, birthday, JSON.stringify(privacy), d.asks_from ?? u.asks_from, u.id);
  return "Saved.";
}

const Correction = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "That name is too long.").optional(),
  branch: z.enum(BRANCHES as [string, ...string[]], "Choose your branch.").optional(), year: z.coerce.number("Choose your year.").int().min(1, "Choose your year.").max(4, "Choose your year.").optional(),
  reason: z.string("Say what went wrong.").trim().min(5, "Say in a few words what went wrong.").max(300, "Keep it under 300 characters."),
});
export type DetailChange = { id: number; user_id: number; new_name: string; branch: string; year: number | null; reason: string; status: string; created_at: string };
export const myCorrection = (db: DB, v: Viewer) => one<DetailChange>(db, "select id, user_id, new_name, branch, year, reason, status, created_at from detail_changes where user_id = ? and status = 'open'", v.user.id);

export function askCorrection(db: DB, v: Viewer, form: FormData): string {
  allow(!v.user.suspended && !!v.user.email_ok, "Confirm your email first.");
  const d = parse(Correction, form), u = v.user, student = u.kind === "student", name = d.name ?? u.name;
  // Alumni can correct only their name here.
  const branch = student ? d.branch ?? u.branch : u.branch, year = student ? d.year ?? u.year : u.year;
  if (year && year > yearsOf(branch)) throw new UserError(`${branch} is a 2-year course. Choose first or second year.`);
  if (name === u.name && branch === u.branch && year === u.year) throw new UserError("This is what your account already says.");
  if (myCorrection(db, v)) throw new UserError("You have already asked. Wait for the council's answer.");
  run(db, "insert into detail_changes (user_id, new_name, branch, year, reason) values (?, ?, ?, ?, ?)", u.id, name, branch, year, d.reason);
  return "Sent to the student council.";
}

/** For the council's page. Leaves out the viewer's own request, which someone else has to answer. */
export function openCorrections(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<Person & { change_id: number; to_name: string; to_branch: string; to_year: number | null; reason: string }>(db, `select ${PERSON}, d.id change_id, coalesce(nullif(d.new_name, ''), u.name) to_name, d.branch to_branch, d.year to_year, d.reason
    from detail_changes d join users u on u.id = d.user_id where d.status = 'open' and u.suspended = 0 and u.id != ? order by d.id`, v.user.id);
}

export function decideDetailChange(db: DB, v: Viewer, id: number, approve: boolean): string {
  allow(isCouncil(v));
  const d = one<DetailChange & { name: string; was_branch: string; was_year: number | null; suspended: number }>(db,
    "select d.*, u.name, u.branch was_branch, u.year was_year, u.suspended from detail_changes d join users u on u.id = d.user_id where d.id = ?", id);
  allow(!!d && d.status !== "joining", "This request does not exist.");
  allow(canVerifyPeople(v, d.user_id), "This is your own request. Another council member has to decide.");
  if (d.status !== "open" || d.suspended) throw new UserError("Someone has already decided this request.");
  run(db, "update detail_changes set status = ?, decided_by = ? where id = ?", approve ? "approved" : "declined", v.user.id, id);
  const name = d.new_name || d.name, now = [name, d.branch, d.year && `year ${d.year}`].filter(Boolean).join(", ");
  if (approve) run(db, "update users set name = ?, branch = ?, year = ? where id = ?", name, d.branch, d.year, d.user_id);
  audit(db, v.user.id, !approve ? "Refused a correction" : d.branch === d.was_branch && d.year === d.was_year ? "Corrected name" : "Corrected branch or year", `user ${d.user_id}`, `${name === d.name ? "" : `${d.name} to ${name}, `}${d.was_branch} ${d.was_year ?? ""} to ${d.branch} ${d.year ?? ""}`);
  notify(db, d.user_id, approve ? `The council corrected your account: ${now}. Your chats follow your branch and year.` : "The council did not change your details. Speak to them if it is still wrong.", "/me");
  return approve ? `Changed to ${now}.` : `Nothing changed for ${d.name}.`;
}

// Women-only plans. The choice is never part of a profile or a search.

export function setWomenOnly(db: DB, v: Viewer, form: FormData): string {
  allow(isVerified(v), "The council has to confirm your account first.");
  if (form.get("want") !== "yes") {
    run(db, "update users set women = '' where id = ?", v.user.id);
    return "Turned off. Women-only plans are hidden again.";
  }
  if (v.user.women) throw new UserError(v.user.women === "yes" ? "The council has already confirmed you." : "You have already asked. Wait for the council's answer.");
  run(db, "update users set women = 'asked' where id = ?", v.user.id);
  return "Sent to the student council.";
}

export function openWomenAsks(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<Person>(db, `select ${PERSON} from users u where u.women = 'asked' and u.verified = 1 and u.suspended = 0 and u.id != ? order by u.id`, v.user.id);
}

/** `id` is the person who asked. */
export function decideWomen(db: DB, v: Viewer, id: number, approve: boolean): string {
  allow(isCouncil(v));
  allow(canVerifyPeople(v, id), "This is your own request. Another council member has to decide.");
  const u = one<Pick<User, "name" | "women">>(db, "select name, women from users where id = ? and verified = 1 and suspended = 0", id);
  if (u?.women !== "asked") throw new UserError("Someone has already decided this request.");
  run(db, "update users set women = ? where id = ?", approve ? "yes" : "", id);
  audit(db, v.user.id, approve ? "Confirmed for women-only plans" : "Refused for women-only plans", `user ${id}`);
  notify(db, id, approve ? "You can now see, join and start women-only plans." : "The council could not confirm you for women-only plans. Speak to them if this is wrong.", "/me");
  return approve ? `${u.name} is confirmed.` : `${u.name} is told.`;
}

const OWN_ROWS = {
  circle: "owner_id", moments: "user_id", birthday_wishes: "from_id", detail_changes: "user_id", hostel_members: "user_id", hostel_issues: "user_id", issue_votes: "user_id", mess_ratings: "user_id",
  plans: "created_by", plan_members: "user_id", fest_helpers: "user_id", fest_passes: "user_id", event_helpers: "user_id", event_waits: "user_id", mutes: "user_id", listings: "user_id", placements: "user_id", paper_wants: "user_id", club_book: "updated_by",
  roles: "user_id", follows: "user_id", rsvps: "user_id", saved_papers: "user_id", messages: "user_id", blocks: "user_id",
  notifications: "user_id", talks: "from_id", teams: "created_by", team_members: "user_id", posts: "author_id", likes: "user_id", reactions: "user_id", flags: "reporter_id", reports: "reporter_id", papers: "uploaded_by", events: "created_by", notices: "created_by",
};
/** Everything this person has put into the site, and nothing about anyone else. */
export function exportData(db: DB, v: Viewer): Record<string, unknown> {
  return {
    account: one(db, "select id, name, email, phone, city, birthday, privacy, asks_from, women, terms_at, kind, year, branch, passout_year, bio, headline, interests, can_help, exam_until, alerts, listed, verified, suspended, created_at from users where id = ?", v.user.id),
    // Without the team's decision, which stays with the club until it sends out the results.
    applications: all(db, "select id, audition_id, user_id, role, role2, answers, stage, round, slot, note_to_applicant, created_at, updated_at from applications where user_id = ?", v.user.id),
    ...Object.fromEntries(Object.entries(OWN_ROWS).map(([table, owner]) => [table, all(db, `select * from ${table} where ${owner} = ?`, v.user.id)])),
  };
}

/** Photo files that go with the account. Read this before `deleteAccount`, delete them after it. Moments are cleared by `clearMoments`, because a reported one waits for the council. */
export const accountPhotos = (db: DB, id: number): string[] => [...auditionPhotosOf(db, id), ...all<{ photo: string }>(db, "select photo from listings where user_id = ? and photo is not null", id).map(l => l.photo)];

/** Files of papers that nobody approved. They go with the account. */
export const accountPapers = (db: DB, id: number): string[] => all<{ file_name: string }>(db, "select file_name from papers where uploaded_by = ? and status != 'approved' and file_name is not null", id).map(p => p.file_name);

/** Other rows point to this person, so the row stays and everything personal in it goes. */
export function eraseAccount(db: DB, id: number) {
  cancelAllPlans(db, id); // First, while the plans still know who is in them and has to be told.
  for (const table of ["roles", "sessions", "follows", "applications", "rsvps", "saved_papers", "notifications", "reads", "reactions", "likes", "team_members", "resets", "email_codes", "detail_changes", "hostel_members", "issue_votes", "mess_ratings", "hostel_issues", "plan_members", "fest_helpers", "fest_passes", "event_helpers", "application_marks", "placements", "two_steps", "spare_codes", "paper_wants", "event_waits", "mutes"]) run(db, `delete from ${table} where user_id = ?`, id);
  run(db, "delete from blocks where ? in (user_id, blocked_id)", id);
  run(db, "delete from circle where ? in (owner_id, member_id)", id);
  run(db, "delete from birthday_wishes where ? in (to_id, from_id)", id);
  // Out of sight at once. The next visit to the close circle page deletes them with their photos.
  run(db, "update moments set expires_at = datetime('now', '-1 minute') where user_id = ?", id);
  run(db, "update channels set name = 'Closed team' where id in (select channel_id from teams where created_by = ?)", id);
  run(db, "update teams set status = 'removed', title = '', about = '', skills = '[]' where created_by = ?", id);
  run(db, "delete from papers where uploaded_by = ? and status != 'approved'", id);
  run(db, "update listings set status = 'removed', title = '', about = '', place = '', photo = null, photo_alt = '' where user_id = ?", id);
  run(db, "update talks set status = 'declined' where ? in (from_id, to_id)", id);
  // Text goes too, except in a message the council still has to decide on.
  run(db, "update messages set hidden = 1, body = case when exists (select 1 from reports r where r.message_id = messages.id and r.status = 'open') then body else '' end where user_id = ?", id);
  run(db, `update users set name = 'Deleted account', email = 'deleted-' || id || '${DELETED}', email_ok = 0, phone = '', city = '', birthday = '', privacy = '{}', asks_from = 'nobody', women = '',
    password_hash = null, bio = '', headline = '', interests = '[]', can_help = '', alerts = '', listed = 0, verified = 0, suspended = 1 where id = ?`, id);
}

export function deleteAccount(db: DB, v: Viewer, form: FormData): string {
  if (form.get("confirm") !== "DELETE") throw new UserError("Type DELETE in capital letters to confirm.");
  // Without this, the only admin could be erased with a stolen password, because a locked post does not show below.
  allow(!v.locked, "You hold a council post. Set up two-step sign-in first, then delete the account.");
  const me = v.user.id;
  for (const [role, why] of [
    ["admin", "You are the only active platform admin. Another admin has to be set up before you can delete this account."],
    ["general_secretary", "You are the only active General Secretary for your part of the council. The platform admin has to give this post to someone else first."],
  ]) {
    // Each part of the council needs its own General Secretary. One without a wing covers all of them.
    for (const mine of v.roles.filter(r => r.role === role))
      if (!one(db, `select 1 from roles r join users u on u.id = r.user_id where r.role = ? and (r.wing is ? or r.wing is null) and u.id != ? and u.verified = 1 and u.suspended = 0 and ${ACTIVE}`, role, mine.wing, me)) throw new UserError(why);
  }
  run(db, "delete from outbox where to_email = ?", v.user.email);
  eraseAccount(db, me);
  audit(db, me, "Deleted own account", `user ${me}`);
  return "Account deleted.";
}
