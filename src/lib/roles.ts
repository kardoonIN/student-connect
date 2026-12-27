import { z } from "zod";
import { allow, parse } from "./act";
import { ACTIVE } from "./chat";
import { all, audit, notify, one, run, type Club, type DB, type Role, type User } from "./db";
import { longDate, todayIST, yearName } from "./format";
import { BRANCHES, yearsOf } from "./options";
import { canGiveRole, canSeePosts, isCouncil, isHead, isWing, runsHostel, WINGS, type RoleScope, type Viewer } from "./permissions";
import { contains } from "./study";

type Input = FormData | Record<string, unknown>;

/** The posts people hold, with what each one lets a person do. Members and core teams are looked after on the club's own page. */
export const POSTS = {
  general_secretary: { title: "General Secretary", can: "Leads this wing. Their own events, clubs and notices in the wing go live at once. They decide what others in the wing send, and choose its Joint Secretaries and club coordinators." },
  joint_secretary: { title: "Joint Secretary", can: "Helps the General Secretary. Confirms accounts and checks events, papers and reports. Someone else in the council checks the events they add." },
  coordinator: { title: "Coordinator", can: "Runs the club: its page, members, auditions, updates and events." },
  class_rep: { title: "Class representative", can: "Adds tests, assignments and dates for the class, and sends it notices." },
  mess_secretary: { title: "Mess secretary", can: "Confirms who lives in the hostel, answers its issues, and looks after its mess menu and notices." },
  mess_member: { title: "Mess member", can: "Helps the mess secretary: writes the mess menu, reads the ratings and sends notices to the hostel." },
} as const;
type PostRole = keyof typeof POSTS;
const LINK: Record<PostRole, string> = { general_secretary: "/council", joint_secretary: "/council", coordinator: "/clubs", class_rep: "/class", mess_secretary: "/hostel", mess_member: "/hostel" };

/** One post in one place. `key` is its address, such as "coordinator:12" or "class_rep:CSE:2". */
export type Post = { key: string; role: PostRole; title: string; place: string; can: string; scope: RoleScope; link: string };
export function readPost(db: DB, key: string): Post | undefined {
  const [role, a = "", b = ""] = key.split(":") as [PostRole, string?, string?], post = (place: string, scope: RoleScope, link = LINK[role]) => ({ key, role, ...POSTS[role], place, scope, link });
  switch (role) {
    case "general_secretary": case "joint_secretary": return isWing(a) ? post(WINGS[a], { wing: a }) : undefined;
    case "coordinator": {
      const c = one<Club>(db, "select * from clubs where id = ? and status = 'active'", a);
      return c && post(c.name, { club_id: c.id, wing: c.wing }, `/clubs/${c.slug}/manage`);
    }
    case "class_rep": return BRANCHES.includes(a) && /^[1-4]$/.test(b) && +b <= yearsOf(a) ? post(`${a}, ${yearName(+b).toLowerCase()}`, { branch: a, year: +b }) : undefined;
    case "mess_secretary": case "mess_member": {
      const h = one<{ id: number; name: string }>(db, "select id, name from hostels where id = ?", a);
      return h && post(h.name, { hostel_id: h.id });
    }
  }
}
/** A council post without a wing covers all of them. It is an old kind that nobody can give any more, so it has no address. */
const keyOf = (r: Role) => [r.role, ...(r.role === "class_rep" ? [r.branch, r.year] : [r.club_id ?? r.hostel_id ?? r.wing ?? "all"])].join(":");
export const mayGive = (v: Viewer, p: Post, personId = 0) => canGiveRole(v, p.role, personId, p.scope);

// Reading

export type Holder = Role & Pick<User, "name" | "suspended"> & { key: string };
/** Everyone who holds a post now. Posts in a hostel are only for people who may give them. */
export function holders(db: DB, v: Viewer): Holder[] {
  allow(canSeePosts(v));
  return all<Holder>(db, `select r.*, u.name, u.suspended from roles r join users u on u.id = r.user_id
    where r.role in (select value from json_each(?)) and ${ACTIVE} order by r.starts_at, r.id`, JSON.stringify(Object.keys(POSTS)))
    .filter(r => (r.hostel_id === null ? isCouncil(v) : isHead(v) || runsHostel(v, r.hostel_id))).map(r => ({ ...r, key: keyOf(r) }));
}
export const activeClubs = (db: DB) => all<Pick<Club, "id" | "name" | "wing" | "palette" | "texture">>(db, "select id, name, wing, palette, texture from clubs where status = 'active' order by name");
export const hostelsFor = (db: DB, v: Viewer) => all<{ id: number; name: string }>(db, "select id, name from hostels order by name").filter(h => isHead(v) || runsHostel(v, h.id));

/** Says which wing looks after something, and who leads it. */
export function whoLooksAfter(db: DB, wing: string | null) {
  if (!isWing(wing)) return wing === null ? "The student council looks after this." : "The platform admin looks after the college offices.";
  const names = all<{ name: string }>(db, `select u.name from roles r join users u on u.id = r.user_id where r.role = 'general_secretary' and (r.wing = ? or r.wing is null) and u.suspended = 0 and ${ACTIVE} order by u.name`, wing).map(u => u.name);
  return `The ${WINGS[wing]} wing looks after this. ${names.length ? `General Secretary: ${names.join(", ")}.` : "It has no General Secretary yet."}`;
}
/** Why this person cannot give the post, in words. */
export function whoGives(db: DB, p: Post) {
  switch (p.role) {
    case "general_secretary": return "Only the platform admin can give or end this post.";
    case "joint_secretary": case "coordinator": return whoLooksAfter(db, p.scope.wing ?? null);
    case "class_rep": return "The student council gives this post.";
    case "mess_secretary": return "A General Secretary gives this post.";
    case "mess_member": return "The mess secretary or a General Secretary gives this post.";
  }
}

type Who = Pick<User, "id" | "name" | "kind" | "year" | "branch" | "passout_year">;
/** Confirmed people who can hold this post. A class representative is from the class. A mess secretary, who is not in the council, finds only people of the hostel. */
function candidates(db: DB, v: Viewer, p: Post, test: string, value: string | number) {
  const narrow = p.role === "class_rep" ? ["and u.kind = 'student' and u.branch = ? and u.year = ?", p.scope.branch!, p.scope.year!] as const
    : !isCouncil(v) ? ["and exists (select 1 from hostel_members m where m.user_id = u.id and m.hostel_id = ? and m.status = 'in' and (m.until is null or m.until >= date('now')))", p.scope.hostel_id!] as const : [""] as const;
  const [sql, ...args] = narrow;
  return all<Who>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from users u
    where u.verified = 1 and u.email_ok = 1 and u.suspended = 0 and ${test} ${sql} order by u.name limit 20`, value, ...args);
}
/** People to choose from. In a class everyone is listed at once; elsewhere two letters of the name are needed. */
export function findFor(db: DB, v: Viewer, p: Post, q: string) {
  allow(mayGive(v, p), whoGives(db, p));
  const few = p.role === "class_rep" || !isCouncil(v);
  return q.trim().length < (few ? 0 : 2) ? [] : candidates(db, v, p, `u.id != ${v.user.id} and u.name like ? escape '\\'`, contains(q.trim()));
}

// Giving and ending

const id = z.coerce.number("Choose a person.").int("Choose a person.");
const Give = z.object({
  id, post: z.string("Choose a post."),
  ends_on: z.union([z.literal(""), z.iso.date()], "Enter a valid end date.").default(""),
});

export function giveRole(db: DB, v: Viewer, input: Input) {
  allow(canSeePosts(v));
  const d = parse(Give, input), post = readPost(db, d.post);
  allow(!!post, "Choose a post.");
  allow(d.id !== v.user.id, "You cannot give a post to yourself.");
  allow(mayGive(v, post, d.id), whoGives(db, post));
  const [p] = candidates(db, v, post, "u.id = ?", d.id);
  allow(!!p, post.role === "class_rep" ? "Choose a person of this class whose account is confirmed." : isCouncil(v) ? "Choose a person whose account is confirmed." : "Choose a person who lives in this hostel.");
  allow(!d.ends_on || d.ends_on >= todayIST(), "The end date cannot be in the past.");
  const s = post.scope, wing = post.role === "coordinator" ? null : s.wing ?? null;
  allow(!one(db, `select 1 from roles r where r.user_id = ? and r.role = ? and r.club_id is ? and r.wing is ? and r.hostel_id is ? and r.branch is ? and r.year is ? and ${ACTIVE}`,
    p.id, post.role, s.club_id ?? null, wing, s.hostel_id ?? null, s.branch ?? null, s.year ?? null), `${p.name} already has this post.`);
  // The post lasts to the end of that day in IST, which is 18:29:59 in UTC.
  run(db, "insert into roles (user_id, role, club_id, wing, hostel_id, branch, year, title, ends_at) values (?,?,?,?,?,?,?,?,?)",
    p.id, post.role, s.club_id ?? null, wing, s.hostel_id ?? null, s.branch ?? null, s.year ?? null, post.title, d.ends_on ? `${d.ends_on} 18:29:59` : null);
  const name = `${post.title}, ${post.place}`;
  audit(db, v.user.id, "Gave role", `user ${p.id}`, d.ends_on ? `${name}, till ${longDate(d.ends_on)}` : name);
  notify(db, p.id, `You have a new post: ${name}.`, post.link);
  return `${p.name} is now ${name}.`;
}

/** The stored post, if this person may end it. */
function mayEnd(db: DB, v: Viewer, roleId: number) {
  allow(canSeePosts(v));
  const r = one<Role & { name: string; place: string | null; club_wing: string | null; active: number }>(db, `select r.*, u.name, coalesce(c.name, h.name) place, c.wing club_wing, (${ACTIVE}) active
    from roles r join users u on u.id = r.user_id left join clubs c on c.id = r.club_id left join hostels h on h.id = r.hostel_id where r.id = ? and r.role in (select value from json_each(?))`, roleId, JSON.stringify(Object.keys(POSTS)));
  allow(!!r, "This post does not exist.");
  allow(r.user_id !== v.user.id, "You cannot end your own post.");
  const post = readPost(db, keyOf(r));
  allow(canGiveRole(v, r.role, r.user_id, { ...r, wing: r.club_wing ?? r.wing }), post ? whoGives(db, post) : "Only the platform admin can give or end this post.");
  allow(!!r.active, "This post has already ended.");
  return { ...r, full: [r.title ?? POSTS[r.role as PostRole].title, post?.place ?? r.place].filter(Boolean).join(", ") };
}
function close(db: DB, v: Viewer, r: ReturnType<typeof mayEnd>) {
  run(db, "update roles set ends_at = datetime('now') where id = ?", r.id);
  audit(db, v.user.id, "Ended role", `user ${r.user_id}`, r.full);
  notify(db, r.user_id, `Your post has ended: ${r.full}.`, "/me");
}
export function endRole(db: DB, v: Viewer, input: Input) {
  const r = mayEnd(db, v, parse(z.object({ id }), input).id);
  close(db, v, r);
  return `${r.name} is no longer ${r.full}.`;
}
/** Gives the post to the next person and ends it for the one who has it. Runs inside act's transaction, so nobody is left without it. */
export function handOver(db: DB, v: Viewer, input: Input) {
  const d = parse(Give.omit({ post: true }).extend({ from: id }), input), r = mayEnd(db, v, d.from);
  const said = giveRole(db, v, { ...d, post: keyOf(r) });
  close(db, v, r);
  return `${said} ${r.name} no longer has this post.`;
}
