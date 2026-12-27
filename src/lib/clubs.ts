import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, notify, one, run, type Club, type DB, type Role, type User } from "./db";
import { wallClubs, type WallClub } from "./home";
import { canDecideClub, canEditClub, canGiveRole, canManageMembers, canProposeClub, headsWing, isCoordinator, isHead, isMember, POWERS, type Power, type Viewer } from "./permissions";
import { looksFor, PALETTES, TEXTURES } from "./posters";
import { whoLooksAfter } from "./roles";

type Input = FormData | Record<string, unknown>;
type Person = Pick<User, "name" | "kind" | "year" | "branch" | "passout_year">;

const ACTIVE = "datetime(r.starts_at) <= datetime('now') and (r.ends_at is null or datetime(r.ends_at) > datetime('now')) and u.suspended = 0";
export const KINDS = ["Club", "Society", "Technical", "Cultural", "Sports", "Social service"] as const;
export const MAX_PENDING = 2;

// Reading

export const clubBySlug = (db: DB, slug: string) => one<Club>(db, "select * from clubs where slug = ?", slug);
/** A club that is not live opens only for the person who proposed it and the General Secretary. */
export const canSeeClub = (v: Viewer | null, c: Club) => c.status === "active" || isHead(v) || (!!v && v.user.id === c.proposed_by);
const activeClub = (db: DB, id: unknown) => one<Club>(db, "select * from clubs where id = ? and status = 'active'", Number(id));

export const isFollowing = (db: DB, userId: number, clubId: number) => !!one(db, "select 1 from follows where user_id = ? and club_id = ?", userId, clubId);

export type Member = Person & { id: number; user_id: number; role: Role["role"]; title: string | null; can: string };
/** People with an active role in the club, coordinators first. */
export const members = (db: DB, clubId: number) => all<Member>(db,
  `select r.id, r.user_id, r.role, r.title, r.can, u.name, u.kind, u.year, u.branch, u.passout_year
   from roles r join users u on u.id = r.user_id where r.club_id = ? and ${ACTIVE} order by r.role = 'coordinator' desc, r.role = 'core' desc, u.name`, clubId);
/** Who runs the club and how many members it has. The core team's and members' names are only for people in that club. */
export function clubPeople(db: DB, v: Viewer | null, clubId: number) {
  const team = members(db, clubId), coordinators = team.filter(m => m.role === "coordinator");
  const rest = team.filter(m => !coordinators.some(c => c.user_id === m.user_id));
  return { coordinators, count: rest.length, members: isMember(v, clubId) ? rest : [] };
}
export const myPendingClubs = (db: DB, userId: number) =>
  all<Pick<Club, "id" | "slug" | "name">>(db, "select id, slug, name from clubs where proposed_by = ? and status = 'pending' order by id", userId);

// Following

export function setFollow(db: DB, v: Viewer, input: Input) {
  const d = parse(z.object({ club: z.coerce.number(), follow: z.enum(["0", "1"]) }), input);
  const c = activeClub(db, d.club);
  allow(!!c && !v.user.suspended);
  if (d.follow === "0") {
    run(db, "delete from follows where user_id = ? and club_id = ?", v.user.id, c.id);
    return `You no longer follow ${c.name}.`;
  }
  run(db, "insert or ignore into follows (user_id, club_id) values (?, ?)", v.user.id, c.id);
  return `You follow ${c.name}.`;
}

const site = (start: RegExp, message: string) => z.string().trim().max(300, message).default("")
  .refine(s => !s || (start.test(s) && URL.canParse(s)), message);
const Look = {
  tagline: z.string().trim().max(120, "Keep the tagline under 120 characters.").default(""),
  about: z.string().trim().max(2000, "Keep the About text under 2,000 characters.").default(""),
  instagram: site(/^https:\/\/(www\.)?instagram\.com\//i, "Use a full Instagram link, like https://www.instagram.com/yourclub"),
  palette: z.string().refine(k => Object.hasOwn(PALETTES, k), "Choose a colour from the list."),
  texture: z.string().refine(k => Object.hasOwn(TEXTURES, k), "Choose a texture from the list."),
};
const Edit = z.object({
  ...Look, club: z.coerce.number(), texture: z.string(),
  how_to_join: z.string().trim().max(1000, "Keep How to join under 1,000 characters.").default(""),
  website: site(/^https:\/\//i, "Use a full website link that starts with https://"),
});
export function updateClub(db: DB, v: Viewer, input: Input) {
  const d = parse(Edit, input);
  const c = activeClub(db, d.club);
  allow(!!c && canEditClub(v, c));
  if (!Object.hasOwn(looksFor(c.slug), d.texture)) throw new UserError("Choose a texture from the list. A club can wear only its own logo.");
  // Once a coordinator has saved the page, the club stands behind its text and the outside source goes.
  run(db, "update clubs set tagline = ?, about = ?, how_to_join = ?, instagram = ?, website = ?, palette = ?, texture = ?, source = ? where id = ?",
    d.tagline, d.about, d.how_to_join, d.instagram, d.website, d.palette, d.texture, isCoordinator(v, c.id) ? "" : c.source, c.id);
  audit(db, v.user.id, "Edited club page", `club ${c.id}`, c.name);
  return "Club page saved.";
}

function activeRole(db: DB, v: Viewer, roleId: number) {
  const r = one<Role & { person: string; club: string; slug: string }>(db,
    `select r.*, u.name person, c.name club, c.slug from roles r join users u on u.id = r.user_id join clubs c on c.id = r.club_id where r.id = ? and ${ACTIVE}`, roleId);
  allow(!!r && canManageMembers(v, r.club_id!));
  return r;
}
export function setTitle(db: DB, v: Viewer, input: Input) {
  const d = parse(z.object({ id: z.coerce.number(), title: z.string().trim().min(2, "Write a title, for example Member.").max(40, "Keep the title under 40 characters.") }), input);
  const r = activeRole(db, v, d.id);
  allow(r.role !== "coordinator" || isCoordinator(v, r.club_id), "Only a coordinator can change a coordinator's title.");
  run(db, "update roles set title = ? where id = ?", d.title, r.id);
  audit(db, v.user.id, "Changed title", `user ${r.user_id}`, `${r.club}: ${r.title ?? ""} to ${d.title}`);
  return `${r.person} is now ${d.title}.`;
}
/** Puts a member in the core team with chosen powers, changes the powers, or takes them all away. */
export function setPowers(db: DB, v: Viewer, roleId: number, can: string[]) {
  const r = activeRole(db, v, roleId), powers = (Object.keys(POWERS) as Power[]).filter(p => can.includes(p));
  allow(r.role !== "coordinator" && canGiveRole(v, "core", r.user_id, { club_id: r.club_id }), "Only a coordinator can give powers, and not to themselves.");
  const role = powers.length ? "core" : "member";
  run(db, "update roles set role = ?, can = ?, title = case when title in ('Member', 'Core team') or title is null then ? else title end where id = ?", role, JSON.stringify(powers), role === "core" ? "Core team" : "Member", r.id);
  audit(db, v.user.id, powers.length ? "Gave club powers" : "Took club powers", `user ${r.user_id}`, `${r.club}: ${powers.map(p => POWERS[p]).join(", ") || "none"}`);
  if (powers.length && r.can !== JSON.stringify(powers)) notify(db, r.user_id, `You are in the core team of ${r.club}. You can: ${powers.map(p => POWERS[p].toLowerCase()).join("; ")}.`, `/clubs/${r.slug}/manage`);
  return powers.length ? `${r.person} is in the core team.` : `${r.person} is a member without extra powers.`;
}
export function endMembership(db: DB, v: Viewer, roleId: number) {
  const r = activeRole(db, v, roleId);
  allow(r.role !== "coordinator", "Only the General Secretary can remove a coordinator.");
  allow(r.role === "member" || isCoordinator(v, r.club_id), "Only a coordinator can remove someone from the core team.");
  run(db, "update roles set ends_at = datetime('now') where id = ?", r.id);
  audit(db, v.user.id, "Ended role", `user ${r.user_id}`, `Member of ${r.club}`);
  notify(db, r.user_id, `Your membership of ${r.club} has ended.`, `/clubs/${r.slug}`);
  return `${r.person} is no longer a member.`;
}
/** A person ends their own membership. A coordinator hands over first, so that a club is never left without one by accident. */
export function leaveClub(db: DB, v: Viewer, clubId: number) {
  const c = activeClub(db, clubId);
  allow(!!c && isMember(v, c.id), "You are not in this club.");
  allow(!isCoordinator(v, c.id), "Ask the General Secretary to choose the next coordinator first. Then you can leave.");
  run(db, "update roles set ends_at = datetime('now') where user_id = ? and club_id = ? and role in ('member','core') and (ends_at is null or datetime(ends_at) > datetime('now'))", v.user.id, c.id);
  audit(db, v.user.id, "Left club", `club ${c.id}`, c.name);
  return `You left ${c.name}.`;
}

/** People this club may add by name: confirmed, and either following the club or listed in People. */
const ADDABLE = `u.verified = 1 and u.suspended = 0 and (u.listed = 1 or exists (select 1 from follows f where f.user_id = u.id and f.club_id = @club))
  and not exists (select 1 from blocks b where b.user_id = u.id and b.blocked_id = @me)
  and not exists (select 1 from roles r where r.user_id = u.id and r.club_id = @club and (r.ends_at is null or datetime(r.ends_at) > datetime('now')))`;
export function peopleToAdd(db: DB, v: Viewer, clubId: number, q: string) {
  allow(canManageMembers(v, clubId));
  if (q.trim().length < 2) return [];
  return db.prepare(`select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from users u where ${ADDABLE} and instr(lower(u.name), lower(@q)) > 0 order by u.name limit 10`)
    .all({ club: clubId, me: v.user.id, q: q.trim() }).map(r => ({ ...r })) as (Person & { id: number })[];
}
export function addMember(db: DB, v: Viewer, clubId: number, userId: number) {
  const c = activeClub(db, clubId);
  allow(!!c && canManageMembers(v, c.id) && canGiveRole(v, "member", userId, { club_id: c.id }));
  const p = db.prepare(`select u.name from users u where ${ADDABLE} and u.id = @id`).get({ club: c.id, me: v.user.id, id: userId }) as { name: string } | undefined;
  if (!p) throw new UserError("This person can't be added. They may already be in the club.");
  run(db, "insert into roles (user_id, role, club_id, title) values (?, 'member', ?, 'Member')", userId, c.id);
  audit(db, v.user.id, "Gave role", `user ${userId}`, `Member of ${c.name}`);
  notify(db, userId, `${v.user.name} added you to ${c.name}. If this is a mistake, you can leave on the club's page.`, `/clubs/${c.slug}`);
  return `${p.name} is now a member.`;
}

// Choosing a club

/** Words in a club's own text that match what a person likes. */
const LIKES: Record<string, RegExp> = {
  Coding: /cod(e|ing)|program|software|develop/i, Robotics: /robot|drone|aviation|vehicle|arduino/i, Design: /design|poster|ui\b/i, Music: /music|sing|band|vocal/i, Dance: /danc/i, Drama: /drama|theatre|act(ing|ors)/i,
  Photography: /photography|film/i, Art: /paint|sketch|craft|\bart/i, Writing: /writ|litera|magazine|poet|journal/i, Debate: /debate|speak|quiz|\bMUN\b/i, Sports: /sport|athlet|cricket|football/i, Gaming: /gaming|esport/i,
  "Social work": /social|teach|donat|volunteer|environment/i, Startups: /startup|entrepreneur|business/i, Research: /research|science|chemi/i, GATE: /gate\b/i, Placements: /placement|career|interview/i,
};
export type ShownClub = WallClub & { why: string };
/**
 * The few clubs a person cares about: their own, the ones with open auditions, and the ones that fit their interests.
 * Everything else waits behind "All clubs".
 */
export function clubsForMe(db: DB, v: Viewer | null) {
  const wall = wallClubs(db).map(c => ({ ...c, why: "" })), everyone = wall.filter(c => c.wing !== "service");
  const words = new Map(all<Pick<Club, "id" | "about" | "kind">>(db, "select id, about, kind from clubs where status = 'active'").map(c => [c.id, `${c.kind} ${c.about}`]));
  const follows = new Set(v ? all<{ club_id: number }>(db, "select club_id from follows where user_id = ?", v.user.id).map(f => f.club_id) : []);
  const mine: ShownClub[] = [], open: ShownClub[] = [], picked: (ShownClub & { hits: number })[] = [], likes = v ? JSON.parse(v.user.interests) as string[] : [];
  for (const c of everyone) {
    const hits = likes.filter(l => LIKES[l]?.test(`${c.name} ${c.tagline} ${words.get(c.id)}`));
    if (isMember(v, c.id)) mine.push({ ...c, why: isCoordinator(v, c.id) ? "You coordinate this club" : "You are a member" });
    else if (follows.has(c.id)) mine.push({ ...c, why: "You follow this club" });
    else if (c.closes) open.push(c);
    else if (hits.length) picked.push({ ...c, why: `Because you like ${hits.slice(0, 2).join(" and ").toLowerCase()}`, hits: hits.length });
  }
  return { mine, open, picked: picked.sort((a, b) => b.hits - a.hits).slice(0, 4), all: everyone, offices: wall.filter(c => c.wing === "service"), likes: likes.length > 0 };
}

// Registering a club

const RESERVED = /^(new|general|ask-seniors|lost-and-found|alumni|year-\d+|(talk|group|plan|branch|class|hostel)(-.*)?|.*-members)$/;
/** A free web address for the club. Its chat channels use the same one, so both tables are checked. */
function freeSlug(db: DB, name: string) {
  let base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "club";
  if (RESERVED.test(base)) base += "-club";
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!one(db, "select 1 from clubs where slug = ?1 union select 1 from channels where slug in (?1, ?1 || '-members')", slug)) return slug;
  }
}
const Proposal = z.object({
  ...Look,
  name: z.string().trim().transform(s => s.replace(/\s+/g, " ")).pipe(z.string().min(2, "Write the club's name.").max(40, "Use a name of up to 40 characters, so it fits the poster.")),
  kind: z.enum(KINDS, "Choose what kind of club it is."),
  wing: z.enum(["cultural", "sports", "technical"], "Choose which part of the council it belongs to.").default("cultural"),
  proposal_note: z.string().trim().min(10, "Tell the General Secretary who runs the club and which faculty member is in charge.").max(1000, "Keep this under 1,000 characters."),
});
/** Returns the new club's slug, so the person can be taken to its page. */
export function proposeClub(db: DB, v: Viewer, input: Input) {
  allow(canProposeClub(v), "The council has to confirm your account before you can register a club.");
  const d = parse(Proposal, input);
  if (myPendingClubs(db, v.user.id).length >= MAX_PENDING) throw new UserError(`You already have ${MAX_PENDING} clubs waiting for a check.`);
  if (one(db, "select 1 from clubs where name = ? collate nocase and status != 'rejected'", d.name)) throw new UserError(`${d.name} is already on Student Connect.`);
  const slug = freeSlug(db, d.name);
  const { lastInsertRowid } = run(db, `insert into clubs (slug, name, kind, wing, tagline, about, instagram, palette, texture, status, proposed_by, proposal_note)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`, slug, d.name, d.kind, d.wing, d.tagline, d.about, d.instagram, d.palette, d.texture, v.user.id, d.proposal_note);
  if (headsWing(v, d.wing)) {
    goLive(db, Number(lastInsertRowid));
    audit(db, v.user.id, "Added club", `club ${lastInsertRowid}`, d.name);
    return slug;
  }
  for (const g of all<{ user_id: number }>(db, `select distinct r.user_id from roles r join users u on u.id = r.user_id where r.role = 'general_secretary' and (r.wing is null or r.wing = ?) and ${ACTIVE}`, d.wing))
    notify(db, g.user_id, `${v.user.name} wants to register ${d.name}.`, "/council");
  return slug;
}

/** Opens a club's page together with its open chat and its members' chat. */
function goLive(db: DB, clubId: number) {
  const c = one<Club>(db, "select * from clubs where id = ?", clubId)!;
  run(db, "update clubs set status = 'active' where id = ?", c.id);
  const channel = "insert into channels (slug, name, about, kind, club_id) values (?, ?, ?, ?, ?)";
  run(db, channel, c.slug, c.name, `Ask ${c.name} anything. Open to all students.`, "club_open", c.id);
  run(db, channel, `${c.slug}-members`, `${c.name} members`, `Only for ${c.name} members.`, "club_members", c.id);
}

/** The General Secretary's answer to a new club. A yes makes it live, with its chat channels and its first coordinator. */
export function decideClub(db: DB, viewer: Viewer, clubId: number, approve: boolean, note: string) {
  const c = one<Club>(db, "select * from clubs where id = ?", clubId);
  allow(!!c && canDecideClub(viewer, c), c && isHead(viewer) && c.proposed_by !== viewer.user.id ? whoLooksAfter(db, c.wing) : undefined);
  if (c.status !== "pending") throw new UserError(`${c.name} has already been decided.`);
  run(db, "update clubs set status = ?, decided_by = ? where id = ?", approve ? "active" : "rejected", viewer.user.id, c.id);
  audit(db, viewer.user.id, approve ? "Approved club" : "Rejected club", `club ${c.id}`, [c.name, note.trim()].filter(Boolean).join(": "));
  if (approve) goLive(db, c.id);
  if (c.proposed_by) {
    if (approve) {
      run(db, "insert into roles (user_id, role, club_id, title) values (?, 'coordinator', ?, 'Coordinator')", c.proposed_by, c.id);
      audit(db, viewer.user.id, "Gave role", `user ${c.proposed_by}`, `Coordinator of ${c.name}`);
    }
    notify(db, c.proposed_by, `${approve ? `${c.name} is live. You are its coordinator.` : `${c.name} was not listed.`} ${note.trim()}`.trim(),
      approve ? `/clubs/${c.slug}/manage` : `/clubs/${c.slug}`);
  }
  return approve ? `${c.name} is live. The person who sent it is now its coordinator.` : `${c.name} was not listed. The person who sent it has been told.`;
}
