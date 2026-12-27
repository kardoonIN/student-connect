import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { momentFor } from "./circle";
import { all, audit, notify, one, run, type DB, type Plan } from "./db";
import { getListing } from "./listings";
import { findPerson } from "./people";
import { canModerate, isVerified, type Viewer } from "./permissions";
import { getPlacement } from "./placements";
import { getPlan, takeDownPlan } from "./plans";

// Reports about people, teams, plans, posts and club updates. Reports about chat messages are in chat.ts.
export const FLAG_REASONS = ["Ragging or harassment", "Abuse or hate", "Fake account or false information", "Spam or scam", "Something else"] as const;
export const FLAG_KINDS = ["person", "team", "post", "plan", "listing", "moment", "placement"] as const;
export type FlagKind = typeof FLAG_KINDS[number];
export type OpenFlag = { kind: FlagKind; target_id: number; n: number; reasons: string; details: string; title: string; owner_id: number; link: string };

const FlagInput = z.object({
  kind: z.enum(FLAG_KINDS), id: z.coerce.number().int(), reason: z.enum(FLAG_REASONS, "Choose a reason."),
  detail: z.string().trim().max(500, "Keep it under 500 characters.").default(""),
});

/** Who is behind the thing, and what to call it. Undefined when it is gone. */
const target = (db: DB, kind: FlagKind, id: number) => one<{ owner_id: number; title: string }>(db,
  kind === "person" ? "select id owner_id, name title from users where id = ? and suspended = 0"
    : kind === "team" ? "select created_by owner_id, title from teams where id = ? and status != 'removed'"
      // Nobody else may learn where a women-only plan goes, the council included. The reason in the report says what is wrong.
      : kind === "plan" ? "select created_by owner_id, case when women_only then 'A women-only plan' else title end title from plans where id = ? and status != 'removed'"
        : kind === "listing" ? "select user_id owner_id, title from listings where id = ? and status != 'removed'"
        : kind === "placement" ? "select user_id owner_id, role || ', ' || company title from placements where id = ? and status = 'open'"
          // The title goes into the record and into alerts, so it says nothing about what was shared.
          : kind === "moment" ? "select m.user_id owner_id, 'A moment by ' || u.name title from moments m join users u on u.id = m.user_id where m.id = ?"
            : "select author_id owner_id, substr(body, 1, 120) title from posts where id = ? and hidden = 0", id);
const linkOf = (db: DB, kind: FlagKind, id: number) => `/${kind === "plan" ? (one<Pick<Plan, "kind">>(db, "select kind from plans where id = ?", id)!.kind === "journey" ? "journeys" : "outings")
  : { person: "people", team: "team-up", post: "updates", listing: "pass-on", moment: "circle", placement: "placements" }[kind]}/${id}`;
const NOUN: Record<FlagKind, string> = { person: "profile", team: "team", post: "club update", plan: "plan", listing: "post", moment: "moment", placement: "placement" };

export function addFlag(db: DB, v: Viewer, input: FormData | Record<string, unknown>) {
  allow(isVerified(v), "The council has to confirm your account before you can report.");
  const d = parse(FlagInput, input), t = target(db, d.kind, d.id);
  if (!t || (d.kind === "person" && !findPerson(db, v, d.id)) || (d.kind === "plan" && !getPlan(db, v, d.id)) || (d.kind === "listing" && !getListing(db, v, d.id)) || (d.kind === "moment" && !momentFor(db, v, d.id)) || (d.kind === "placement" && !getPlacement(db, v, d.id))) throw new UserError("This no longer exists.");
  if (t.owner_id === v.user.id) throw new UserError("You can't report yourself.");
  const { changes } = run(db, "insert or ignore into flags (kind, target_id, reporter_id, reason, detail) values (?,?,?,?,?)", d.kind, d.id, v.user.id, d.reason, d.detail);
  if (!changes) throw new UserError("You have already reported this.");
  return "Report sent to the student council.";
}

export function openFlags(db: DB, v: Viewer): OpenFlag[] {
  allow(canModerate(v));
  return all<Omit<OpenFlag, "title" | "owner_id" | "link">>(db, `select kind, target_id, count(*) n, json_group_array(distinct reason) reasons, group_concat(nullif(detail, ''), char(10)) details
    from flags where status = 'open' group by kind, target_id order by min(id)`).flatMap(f => {
    const t = target(db, f.kind, f.target_id);
    return t ? [{ ...f, details: f.details ?? "", ...t, link: linkOf(db, f.kind, f.target_id) }] : [];
  });
}

/** `act` takes down a team, an update, a plan or a post. For a person it only closes the report; suspending is a separate step with its own rule. */
export function decideFlag(db: DB, v: Viewer, kind: FlagKind, id: number, act: boolean) {
  allow(canModerate(v));
  const t = target(db, kind, id);
  if (t) allow(t.owner_id !== v.user.id, "This is about you. Another council member has to decide.");
  const reporters = all<{ reporter_id: number }>(db, "select reporter_id from flags where kind = ? and target_id = ? and status = 'open'", kind, id);
  if (!reporters.length) throw new UserError("Someone has already decided this report.");
  run(db, "update flags set status = ?, decided_by = ? where kind = ? and target_id = ? and status = 'open'", act ? "acted" : "kept", v.user.id, kind, id);
  if (act && kind === "team") run(db, "update teams set status = 'removed' where id = ?", id);
  if (act && kind === "plan") takeDownPlan(db, id);
  if (act && kind === "listing") run(db, "update listings set status = 'removed' where id = ?", id);
  if (act && kind === "placement") run(db, "update placements set status = 'removed' where id = ?", id);
  if (act && kind === "moment") run(db, "update moments set expires_at = datetime('now', '-1 minute') where id = ?", id);
  if (act && kind === "post") run(db, "update posts set hidden = 1 where id = ?", id);
  if (act && t && kind !== "person") notify(db, t.owner_id, `The council took down your ${NOUN[kind]}: ${t.title}`, "/");
  audit(db, v.user.id, act ? "Acted on report" : "Kept after report", `${kind} ${id}`, t?.title ?? "");
  for (const r of reporters) notify(db, r.reporter_id, act ? "The council acted on something you reported." : "The council checked something you reported and kept it.", "/");
  return act ? "Done. The people who reported it have been told." : "Kept. The people who reported it have been told.";
}
