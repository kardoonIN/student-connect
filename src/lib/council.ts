import { z } from "zod";
import { allow, parse } from "./act";
import { ACTIVE } from "./chat";
import { all, audit, DELETED, notify, one, run, type Club, type DB, type Event, type Paper, type User } from "./db";
import { publishChange, tellFollowers, waitingChange, waitsSql, whatChanged, type EventDetails } from "./events";
import { nowIST } from "./format";
import { hallTaken } from "./clashes";
import { canDecideEvent, canModerate, canReviewPaper, canSeeAuditLog, canSuspend, canVerifyPeople, isCouncil, isHead, type Viewer } from "./permissions";
import { whoLooksAfter } from "./roles";
import { answerWants, contains, paperName } from "./study";

type Input = FormData | Record<string, unknown>;
type Who = Pick<User, "id" | "name" | "kind" | "year" | "branch" | "passout_year">;
const WHO = "u.id, u.name, u.kind, u.year, u.branch, u.passout_year";

// Reading

/** The only place where another person's email and phone are read: the council needs them to check who someone is. People who have not proved their email are not here yet. */
export function waitingPeople(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<Who & Pick<User, "email" | "phone" | "created_at"> & { proof: string | null }>(db, `select ${WHO}, u.email, u.phone, u.created_at,
      (select reason from detail_changes d where d.user_id = u.id and d.status = 'joining') proof
    from users u where verified = 0 and suspended = 0 and email_ok = 1 order by u.id`);
}

export type Person = Who & Pick<User, "verified" | "suspended"> & { two_step: number };
/** Confirmed or suspended people whose name contains `q`. */
export function findPeople(db: DB, v: Viewer, q: string) {
  allow(isHead(v));
  return q.trim().length < 2 ? [] : all<Person>(db,
    `select ${WHO}, u.verified, u.suspended, exists(select 1 from two_steps t where t.user_id = u.id and t.on_at is not null) two_step from users u where (verified = 1 or suspended = 1) and email not like '%${DELETED}' and name like ? escape '\\' order by name limit 20`, contains(q.trim()));
}

/** For a change, the new version is in the usual fields, and `changed` says what differs from the public one. */
export type PendingEvent = Event & { club: string | null; creator: string; sender: string; changed: string[] | null };
/** What waits in other hands: the person's own things, and those of another wing. */
export function elsewhere(db: DB, v: Viewer, rows: { wing: string | null; by: number | null; name: string }[]): string[] {
  const own = rows.filter(r => r.by === v.user.id), rest = Map.groupBy(rows.filter(r => r.by !== v.user.id), r => r.wing);
  return [...own.map(r => `You added or changed ${r.name}, so someone else in the council has to decide.`), ...[...rest].map(([wing, list]) => `${list.map(r => r.name).join(", ")}: ${whoLooksAfter(db, wing)}`)];
}
export function pendingEvents(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<PendingEvent>(db, `select e.*, c.name club, u.name creator, coalesce(w.name, u.name) sender from events e join users u on u.id = e.created_by
    left join users w on w.id = e.changed_by left join clubs c on c.id = e.club_id where ${waitsSql()} order by e.starts_at`)
    .map(e => { const d: EventDetails | null = waitingChange(e); return { ...e, ...d, changed: d && whatChanged(e, d) }; });
}

export function pendingPapers(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<Paper & { uploader: string; same: number }>(db, `select p.*, u.name uploader, exists(select 1 from papers o where o.status = 'approved' and o.subject = p.subject
      and o.branch = p.branch and o.semester = p.semester and o.exam_type = p.exam_type and o.year = p.year) same
    from papers p join users u on u.id = p.uploaded_by where p.status = 'pending' order by p.id`);
}

/** Reported messages, with only the reported message itself and never the rest of the chat. */
export function openReports(db: DB, v: Viewer) {
  allow(canModerate(v));
  return all<{ id: number; body: string; user_id: number; author: string; n: number; reasons: string }>(db,
    `select m.id, m.body, m.user_id, u.name author, count(*) n, json_group_array(distinct r.reason) reasons
     from reports r join messages m on m.id = r.message_id join users u on u.id = m.user_id where r.status = 'open' group by m.id order by min(r.id)`);
}

export function pendingClubs(db: DB, v: Viewer) {
  allow(isCouncil(v));
  return all<Club & { proposer: string | null }>(db, "select c.*, u.name proposer from clubs c left join users u on u.id = c.proposed_by where c.status = 'pending' order by c.id");
}
export function auditRows(db: DB, v: Viewer) {
  allow(canSeeAuditLog(v));
  return all<{ id: number; actor: string | null; action: string; target: string; detail: string; created_at: string }>(db,
    `select l.id, a.name actor, l.action, coalesce(t.name, l.target) target, l.detail, l.created_at from audit_log l
     left join users a on a.id = l.actor_id left join users t on l.target = 'user ' || t.id order by l.id desc limit 100`);
}

// Deciding. Each one checks the stored row, refuses the person's own things, and refuses a second decision.

const id = z.coerce.number().int();
const note = z.string().trim().max(500, "Keep the note under 500 letters.").default("");
const Decision = z.object({ id, decision: z.enum(["yes", "no"], "Choose what to do."), note })
  .refine(d => d.decision === "yes" || d.note, "Write a short reason. The person will see it.")
  .transform(d => ({ ...d, yes: d.decision === "yes" }));
const withNote = (text: string, n: string) => (n ? `${text} Note: ${n}` : text);

export function decideAccount(db: DB, v: Viewer, input: Input) {
  allow(isCouncil(v));
  const d = parse(Decision, input);
  const p = one<User>(db, "select * from users where id = ?", d.id);
  allow(!!p, "This account does not exist.");
  allow(canVerifyPeople(v, p.id), "Someone else has to confirm your own account.");
  allow(!p.verified && !p.suspended, "Someone has already decided this account.");
  allow(!!p.email_ok, "This person has not entered the code from their email yet.");
  run(db, d.yes ? "update users set verified = 1 where id = ?" : "update users set suspended = 1 where id = ?", p.id);
  audit(db, v.user.id, d.yes ? "Confirmed account" : "Rejected account", `user ${p.id}`, d.note);
  notify(db, p.id, d.yes ? "Your account is confirmed. Chat, applications and papers are open to you now." : withNote("The council did not confirm your account.", d.note));
  return d.yes ? `${p.name} is confirmed.` : `${p.name}'s account is rejected.`;
}

/** Checked on the stored role, because a suspended person's roles do not load. */
export const inCouncil = (db: DB, userId: number) => !!one(db, `select 1 from roles r where r.user_id = ? and r.role in ('admin', 'general_secretary', 'joint_secretary') and ${ACTIVE}`, userId);

export function setSuspended(db: DB, v: Viewer, input: Input) {
  allow(isHead(v), "Only the General Secretary can do this.");
  const d = parse(z.object({ id, suspend: z.enum(["0", "1"]), note: note.pipe(z.string().min(3, "Write a short reason. The person will see it.")) }), input);
  const p = one<User>(db, "select * from users where id = ?", d.id), suspend = d.suspend === "1";
  allow(!!p && !p.email.endsWith(DELETED), "This account does not exist.");
  allow(canSuspend(v, p.id, inCouncil(db, p.id)), v.user.id === p.id ? "You cannot suspend or restore your own account." : "Only a platform admin can suspend or restore someone who holds a council post.");
  allow(!!p.suspended !== suspend, suspend ? `${p.name} is already suspended.` : `${p.name} is not suspended.`);
  run(db, "update users set suspended = ? where id = ?", suspend ? 1 : 0, p.id);
  if (suspend) run(db, "delete from sessions where user_id = ?", p.id);
  audit(db, v.user.id, suspend ? "Suspended account" : "Restored account", `user ${p.id}`, d.note);
  notify(db, p.id, withNote(suspend ? "Your account is suspended." : "Your account is open again.", d.note));
  return suspend ? `${p.name} is suspended and signed out.` : p.verified ? `${p.name} is restored.` : `${p.name} is restored and is back in the list to confirm.`;
}

export function decideEvent(db: DB, v: Viewer, input: Input) {
  allow(isCouncil(v));
  const d = parse(Decision, input);
  const e = one<Event & { club: string | null }>(db, "select e.*, c.name club from events e left join clubs c on c.id = e.club_id where e.id = ?", d.id);
  allow(!!e, "This event does not exist.");
  allow(e.created_by !== v.user.id, "You created this event, so another council member has to decide.");
  allow(e.changed_by !== v.user.id, "You made this change, so another council member has to decide.");
  allow(canDecideEvent(v, e), whoLooksAfter(db, e.wing));
  const change = waitingChange(e);
  allow(e.status === "pending" || !!change, "This event is already decided.");
  // The page sends which version was read, so nobody approves words they have not seen.
  const { edits, anyway } = parse(z.object({ edits: z.coerce.number().default(0), anyway: z.string().default("") }), input);
  allow(edits === e.edits, "This event was changed while you were reading. Open the page again and check the new version.");
  // The page sends "anyway" only when it showed the warning.
  const taken = d.yes ? hallTaken(db, v, change ?? e, e.id) : [], shares = taken.length ? `shares the hall with ${taken.map(c => c.title).join(", ")}` : "";
  allow(!taken.length || !!anyway, `${taken[0]?.title} now has this hall at that time. Open the page again and check.`);
  if (change) {
    let told = 0;
    if (d.yes) {
      allow(change.starts_at > nowIST(), "The new start time has already passed. Send it back, so the organisers can choose another.");
      told = publishChange(db, e, change, v.user.id);
    } else run(db, "update events set changes = '' where id = ?", e.id);
    audit(db, v.user.id, d.yes ? "Approved event change" : "Sent back event change", `event ${e.id}`, [e.title, d.note, shares].filter(Boolean).join(": "));
    for (const id of new Set([e.created_by, e.changed_by ?? e.created_by])) notify(db, id, withNote(`The change to ${e.title} was ${d.yes ? "approved" : "sent back"}.`, d.note), `/events/${e.id}`);
    return d.yes ? `The change to ${e.title} is approved.${told ? " People who are going have been told." : ""}` : `The change to ${e.title} is sent back. The event stays as it was.`;
  }
  run(db, "update events set status = ?, decided_by = ?, decision_note = ? where id = ?", d.yes ? "approved" : "rejected", v.user.id, d.note, e.id);
  audit(db, v.user.id, d.yes ? "Approved event" : "Sent back event", `event ${e.id}`, [e.title, d.note, shares].filter(Boolean).join(": "));
  notify(db, e.created_by, withNote(`${e.title} was ${d.yes ? "approved" : "sent back"}.`, d.note), `/events/${e.id}`);
  if (d.yes) tellFollowers(db, e.id);
  return d.yes ? `${e.title} is approved.` : `${e.title} is sent back.`;
}

export function decidePaper(db: DB, v: Viewer, input: Input) {
  allow(isCouncil(v));
  const d = parse(Decision, input);
  const p = one<Paper>(db, "select * from papers where id = ?", d.id);
  allow(!!p, "This paper does not exist.");
  allow(canReviewPaper(v, p), "You added this paper, so another council member has to check it.");
  allow(p.status === "pending", "This paper is already decided.");
  run(db, "update papers set status = ?, reviewed_by = ?, review_note = ? where id = ?", d.yes ? "approved" : "rejected", v.user.id, d.note, p.id);
  audit(db, v.user.id, d.yes ? "Approved paper" : "Rejected paper", `paper ${p.id}`, [paperName(p), d.note].filter(Boolean).join(": "));
  notify(db, p.uploaded_by, withNote(`Your paper ${paperName(p)} was ${d.yes ? "approved. Thank you." : "not approved."}`, d.note), "/study/upload");
  if (d.yes) answerWants(db, p);
  return `${paperName(p)} is ${d.yes ? "approved" : "rejected"}.`;
}
