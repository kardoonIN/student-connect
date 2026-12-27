import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, notify, one, run, type DB, type Notice } from "./db";
import { clubIdFrom, postingAs } from "./events";
import { yearName } from "./format";
import { BRANCHES, yearsOf } from "./options";
import { canPostNotice, headsWing, isCouncil, isHead, isVerified, runsMess, type Viewer } from "./permissions";

/** Someone a person can write notices as, with the people they can reach. `key` is a club's slug, or empty for a post in the council, a class or a hostel. */
export type Desk = { key: string; name: string; club: string; urgent: boolean; to: { value: string; label: string }[] };

export function noticeDesks(db: DB, v: Viewer): Desk[] {
  if (!isVerified(v)) return [];
  const desks: Desk[] = postingAs(db, v, "posts").map(c => ({ key: c.slug, name: c.name, club: c.slug, urgent: false, to: [{ value: "members", label: "Members only" }, { value: "everyone", label: "Everyone who follows the club" }] }));
  for (const r of v.roles) if (r.role === "class_rep" && r.branch && r.year)
    desks.push({ key: `class:${r.branch}:${r.year}`, name: `${r.branch}, ${yearName(r.year)}`, club: "", urgent: false, to: [{ value: `class:${r.branch}:${r.year}`, label: "My class" }] });
  const hostels = all<{ id: number; name: string }>(db, "select id, name from hostels order by name");
  for (const h of hostels) if (runsMess(v, h.id)) desks.push({ key: `hostel:${h.id}`, name: h.name, club: "", urgent: false, to: [{ value: `hostel:${h.id}`, label: "Everyone who lives there" }] });
  if (isCouncil(v)) desks.push({
    key: "", name: "Student council", club: "", urgent: true, to: [
      { value: "everyone", label: "Everyone" }, ...[1, 2, 3, 4].map(y => ({ value: `year${y}`, label: yearName(y) })), { value: "alumni", label: "Alumni" },
      ...BRANCHES.map(b => ({ value: `branch:${b}`, label: `${b}, all years` })), ...hostels.map(h => ({ value: `hostel:${h.id}`, label: h.name })),
    ],
  });
  return desks;
}

/** Who a notice went to, in words. A hostel notice is only shown to people of that hostel. */
export function audienceName(audience: string): string {
  const [kind, a, b] = audience.split(":");
  if (kind === "branch") return `${a}, all years`;
  if (kind === "class") return `${a}, ${yearName(Number(b)).toLowerCase()}`;
  if (kind === "hostel") return "Your hostel";
  if (kind.startsWith("year")) return yearName(Number(kind.slice(4)));
  return { everyone: "Everyone", members: "Club members", alumni: "Alumni" }[kind] ?? "";
}
export const noticeFrom = (n: { club_name: string | null; audience: string }) => n.club_name ?? (n.audience.startsWith("class:") ? "Class representative" : n.audience.startsWith("hostel:") ? "Hostel" : "Student council");

const isAudience = (s: string) => {
  const [kind, a, b, ...rest] = s.split(":");
  if (kind === "branch") return BRANCHES.includes(a) && b === undefined;
  if (kind === "class") return BRANCHES.includes(a) && /^[1-4]$/.test(b) && Number(b) <= yearsOf(a) && !rest.length;
  return /^(everyone|members|alumni|year[1-4]|hostel:\d{1,6})$/.test(s);
};
const NewNotice = z.object({
  club: z.string().default(""),
  title: z.string().trim().min(4, "Give the notice a title.").max(120, "Keep the title under 120 characters."),
  body: z.string().trim().min(10, "Write the notice.").max(4000, "Keep the notice under 4000 characters."),
  audience: z.string("Choose who should get this.").refine(isAudience, "Choose who should get this."),
  urgent: z.string().optional(),
});

export function postNotice(db: DB, v: Viewer, input: FormData | Record<string, unknown>) {
  const d = parse(NewNotice, input);
  const clubId = clubIdFrom(db, d.club), [kind, a, b] = d.audience.split(":");
  allow(canPostNotice(v, clubId, d.audience), "You cannot send a notice to these people.");
  allow(!d.urgent || (clubId === null && isCouncil(v)), "Only the council can mark a notice as urgent.");
  if (kind === "hostel" && !one(db, "select 1 from hostels where id = ?", Number(a))) throw new UserError("Choose who should get this.");
  const { lastInsertRowid } = run(db, "insert into notices (club_id, title, body, audience, urgent, created_by) values (?,?,?,?,?,?)",
    clubId, d.title, d.body, d.audience, d.urgent ? 1 : 0, v.user.id);

  // Club, class and hostel notices alert their own people. Council notices alert only when urgent, so alerts stay useful.
  const active = "(r.ends_at is null or datetime(r.ends_at) > datetime('now'))";
  const send = (text: string, who: string, ...p: (string | number)[]) =>
    run(db, `insert into notifications (user_id, text, link) select u.id, ?, '/notices' from users u where u.verified = 1 and u.suspended = 0 and u.id != ? and ${who}`, text, v.user.id, ...p);
  if (clubId !== null) {
    const team = `exists (select 1 from roles r where r.user_id = u.id and r.club_id = ? and ${active})`;
    send(d.title, team, clubId);
    // Followers who are not in the club choose when they hear club news.
    if (d.audience === "everyone") for (const u of all<{ id: number }>(db, `select u.id from follows f join users u on u.id = f.user_id where f.club_id = ? and u.verified = 1 and u.suspended = 0 and u.id != ? and not ${team}`, clubId, v.user.id, clubId)) notify(db, u.id, d.title, "/notices", "notices");
  }
  else if (kind === "class") send(d.title, "u.kind = 'student' and u.branch = ? and u.year = ?", a, Number(b));
  else if (kind === "hostel") send(d.title, "exists (select 1 from hostel_members m where m.user_id = u.id and m.hostel_id = ? and m.status = 'in' and (m.until is null or m.until >= date('now')))", Number(a));
  else if (d.urgent) send(`Urgent: ${d.title}`, "(? = 'everyone' or (? = 'alumni' and u.kind = 'alumni') or (u.kind = 'student' and (? = 'year' || u.year or ? = 'branch:' || u.branch)))", d.audience, d.audience, d.audience, d.audience);
  audit(db, v.user.id, "Posted notice", `notice ${lastInsertRowid}`, `${d.title} (${d.audience})`);
}

export const canTakeDown = (v: Viewer | null, n: Pick<Notice, "created_by" | "club_id" | "audience"> & { club_wing: string | null }) =>
  isVerified(v) && ((n.created_by === v.user.id && canPostNotice(v, n.club_id, n.audience)) || (n.club_id === null ? isHead(v) : headsWing(v, n.club_wing)));
export function takeDownNotice(db: DB, v: Viewer, noticeId: number) {
  const n = one<Notice & { club_wing: string | null }>(db, "select n.*, c.wing club_wing from notices n left join clubs c on c.id = n.club_id where n.id = ?", noticeId);
  allow(!!n && canTakeDown(v, n), "You cannot take down this notice.");
  run(db, "delete from notices where id = ?", noticeId);
  audit(db, v.user.id, "Took down notice", `notice ${noticeId}`, n.title);
  return "Notice taken down.";
}
