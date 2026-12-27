import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, one, run, type DB } from "./db";
import { addDays, plural, sessionStart, todayIST } from "./format";
import { canReadBook, canWriteBook, type Viewer } from "./permissions";

/*
 * The handover book of a club. It belongs to the club and not to a person, so it stays when the coordinators change.
 * Only the club's own team reads it.
 */

export const KINDS = { plan: "Plan of the year", know: "Good to know", ask: "Who to ask" } as const;
export type Kind = keyof typeof KINDS;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The college year runs from July to June. */
export const SESSION = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
export type Entry = { id: number; club_id: number; kind: Kind; month: number | null; title: string; body: string; updated_at: string; by: string | null; done: number };
type Input = FormData | Record<string, unknown>;
const Id = z.coerce.number().int();
const TEAM_ONLY = "Only the team of this club can open its book.", WRITERS = "Only coordinators, and team members who look after the club page, can change the book.";

/** A tick counts for one college year. In July the same plan starts fresh. */
export function book(db: DB, v: Viewer, clubId: number): Entry[] {
  allow(canReadBook(v, clubId), TEAM_ONLY);
  return all<Entry>(db, `select b.id, b.club_id, b.kind, b.month, b.title, b.body, b.updated_at, u.name by, coalesce(b.done_at >= ?, 0) done
    from club_book b left join users u on u.id = b.updated_by where b.club_id = ? order by (coalesce(b.month, 7) + 5) % 12, b.id`, sessionStart(), clubId);
}

// The book outlives the people in it, so it never holds a private phone number.
const noPhone = (s: string) => !/\d{10}/.test(s.replace(/[\s().-]/g, ""));
const words = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).refine(noPhone, "Leave phone numbers out. Write the post or the office, and use chat for people.");
export function saveEntry(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ club: Id, id: Id.optional(), kind: z.enum(Object.keys(KINDS) as Kind[], "Choose where it goes."), month: z.coerce.number().int().min(1).max(12).optional().catch(undefined), title: words(90).min(1, "Write a title."), body: words(1500).default("") }), input);
  allow(canWriteBook(v, d.club), WRITERS);
  if (d.kind === "plan" && !d.month) throw new UserError("Choose the month.");
  const month = d.kind === "plan" ? d.month! : null;
  if (d.id) {
    if (!run(db, "update club_book set kind = ?, month = ?, title = ?, body = ?, updated_by = ?, updated_at = datetime('now') where id = ? and club_id = ?", d.kind, month, d.title, d.body, v.user.id, d.id, d.club).changes) throw new UserError("Someone has already removed this.");
    return "Saved.";
  }
  allow(one<{ n: number }>(db, "select count(*) n from club_book where club_id = ?", d.club)!.n < 150, "The book is full. Remove something old first.");
  run(db, "insert into club_book (club_id, kind, month, title, body, updated_by) values (?,?,?,?,?,?)", d.club, d.kind, month, d.title, d.body, v.user.id);
  return "Added to the book.";
}
const find = (db: DB, id: number) => { const e = one<{ id: number; club_id: number; kind: Kind; title: string }>(db, "select id, club_id, kind, title from club_book where id = ?", id); if (!e) throw new UserError("Someone has already removed this."); return e; };
export function removeEntry(db: DB, v: Viewer, input: Input): string {
  const e = find(db, parse(z.object({ id: Id }), input).id);
  allow(canWriteBook(v, e.club_id), WRITERS);
  run(db, "delete from club_book where id = ?", e.id);
  audit(db, v.user.id, "Removed from handover book", `club ${e.club_id}`, e.title);
  return "Removed.";
}
/** Anyone in the team can tick a job. */
export function tick(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, on: z.enum(["1", "0"]) }), input), e = find(db, d.id);
  allow(canReadBook(v, e.club_id), TEAM_ONLY);
  allow(e.kind === "plan", "Only jobs in the plan can be ticked.");
  run(db, "update club_book set done_at = case when ? = '1' then datetime('now') end where id = ?", d.on, e.id);
  return d.on === "1" ? "Done." : "Open again.";
}

/** General jobs of any club, to change and add to. Nothing here is a date or a rule of the institute. */
export const STARTERS: [month: number, title: string, body: string][] = [
  [7, "Check the club page", "Is the text still right? Do the links work? Does it say how to join?"],
  [7, "Plan the year with the team", "Write down the two or three things you want to do, and who looks after each one."],
  [8, "Meet the new first years", "Show what the club does before you ask anyone to join."],
  [9, "Open auditions", "Start from a ready form on the club's desk."],
  [10, "Welcome the new members", "Give everyone one small job in the first month."],
  [1, "Decide what the club does at the fests", "Ask the fest's team what they need, and by when."],
  [3, "Look for the next coordinators", "Let them run one event while you are still here to help."],
  [5, "Write down what you learnt", "What went well, what cost too much time, and what to stop doing."],
  [6, "Hand over", "Go through this book together, and ask the General Secretary to change the posts."],
];
export function startBook(db: DB, v: Viewer, input: Input): string {
  const { club } = parse(z.object({ club: Id }), input);
  allow(canWriteBook(v, club), WRITERS);
  if (one(db, "select 1 from club_book where club_id = ? and kind = 'plan'", club)) throw new UserError("The plan has already been started.");
  for (const [month, title, body] of STARTERS) run(db, "insert into club_book (club_id, kind, month, title, body, updated_by) values (?, 'plan', ?, ?, ?, ?)", club, month, title, body, v.user.id);
  return "The plan is in the book. Move and change what does not fit.";
}

/** One line for the club's desk. New coordinators are asked to read, those who leave soon are asked to finish. */
export function bookLine(db: DB, v: Viewer, clubId: number): string {
  const list = book(db, v, clubId), post = v.roles.find(r => r.role === "coordinator" && r.club_id === clubId), today = todayIST(), month = Number(today.slice(5, 7));
  if (!list.length) return "Write down how the club runs, for the people after you";
  if (post?.ends_at && post.ends_at.slice(0, 10) <= addDays(today, 60)) return "Your post ends soon. Finish it for the next coordinator";
  if (post && post.starts_at.slice(0, 10) >= addDays(today, -30)) return "New in this post? Start here";
  const open = list.filter(e => e.kind === "plan" && e.month === month && !e.done).length;
  return open ? `${plural(open, "job")} for ${MONTHS[month - 1]}` : "The plan of the year, tips, and who to ask";
}
