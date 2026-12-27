import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { notBlockedSql } from "./audience";
import { all, audit, one, run, type DB, type Placement } from "./db";
import { todayIST } from "./format";
import type { Person } from "./people";
import { canSharePlacement, isVerified, ownsPlacement, type Viewer } from "./permissions";
import { contains } from "./study";

// What students and alumni tell about their own offers. The official figures are in placement-facts.ts.
export const OFFER_KINDS = { job: "Job", intern: "Internship" } as const;
export const OFFER_WAYS = { campus: "On campus", off: "Off campus", ppo: "Offer after an internship", referral: "Through a referral" } as const;
export const MAX_SHARED = 10;
const OLDEST = 1990, LAKH = 100000;

export type SharedPlacement = Pick<Placement, "id" | "kind" | "company" | "role" | "year" | "pay" | "way" | "rounds" | "tips"> & { owner: Person; mine: boolean };
/** "12.5 LPA" for a job, "₹70,000 a month" for an internship. */
export const payText = (p: Pick<Placement, "kind" | "pay">) => p.pay === null ? "" : p.kind === "job" ? `${p.pay / LAKH} LPA` : `₹${p.pay.toLocaleString("en-IN")} a month`;

const seenSql = (v: Viewer) => `p.status = 'open' and u.suspended = 0 and u.verified = 1 and ${notBlockedSql("p.user_id", String(v.user.id))}`;
function rows(db: DB, v: Viewer | null, where: string, args: (string | number)[], limit = 60): SharedPlacement[] {
  if (!isVerified(v)) return [];
  return all<Omit<SharedPlacement, "owner" | "mine"> & { owner: string }>(db, `select p.id, p.kind, p.company, p.role, p.year, p.pay, p.way, p.rounds, p.tips,
      json_object('id', u.id, 'name', u.name, 'kind', u.kind, 'year', u.year, 'branch', u.branch, 'passout_year', u.passout_year) owner
    from placements p join users u on u.id = p.user_id where ${where} order by p.year desc, p.id desc limit ?`, ...args, limit)
    .map(p => { const owner: Person = JSON.parse(p.owner); return { ...p, owner, mine: owner.id === v.user.id }; });
}

/** What people shared, newest year first. `branch` keeps one branch. */
export function sharedPlacements(db: DB, v: Viewer | null, { q = "", branch = "", limit }: { q?: string; branch?: string; limit?: number } = {}): SharedPlacement[] {
  if (!isVerified(v)) return [];
  const like = contains(q.trim());
  return rows(db, v, `${seenSql(v)} and (p.company like ? escape '\\' or p.role like ? escape '\\') and (? = '' or u.branch = ?)`, [like, like, branch, branch], limit);
}
export const getPlacement = (db: DB, v: Viewer | null, id: number): SharedPlacement | null =>
  !isVerified(v) || !Number.isSafeInteger(id) ? null : rows(db, v, `p.id = ? and ${seenSql(v)}`, [id])[0] ?? null;
/** For profiles: this person shared an offer that I can see, so I may ask to connect. */
export const metInPlacement = (db: DB, v: Viewer, id: number): boolean =>
  isVerified(v) && !!one(db, `select 1 from placements p join users u on u.id = p.user_id where p.user_id = ? and ${seenSql(v)}`, id);

type Input = FormData | Record<string, unknown>;
const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`).default("");
const Offer = z.object({
  kind: z.enum(["job", "intern"], "Choose a job or an internship."),
  company: z.string("Write the company's name.").trim().min(2, "Write the company's name.").max(80, "Keep the company's name under 80 characters."),
  role: z.string("Write your role.").trim().min(2, "Write your role, such as Software engineer.").max(80, "Keep the role under 80 characters."),
  year: z.coerce.number("Write the year of the offer.").int().min(OLDEST, "Check the year of the offer.").refine(y => y <= Number(todayIST().slice(0, 4)), "The offer's year can't be in the future."),
  way: z.enum(Object.keys(OFFER_WAYS) as (keyof typeof OFFER_WAYS)[], "Choose how you got it."),
  pay: z.string().trim().default(""), rounds: text(800, "the rounds"), tips: text(800, "your advice"),
}).transform((d, ctx) => {
  if (!d.pay) return { ...d, pay: null };
  const ok = d.kind === "job" ? /^\d{1,3}(\.\d{1,2})?$/.test(d.pay) && +d.pay > 0 : /^\d{3,7}$/.test(d.pay) && +d.pay > 0;
  if (!ok) ctx.addIssue({ code: "custom", path: ["pay"], message: d.kind === "job" ? "Write the package in lakh a year, such as 6.5, or leave it empty." : "Write the stipend in whole rupees a month, such as 25000, or leave it empty." });
  return { ...d, pay: d.kind === "job" ? Math.round(+d.pay * LAKH) : +d.pay };
});

/** Adds my offer, or changes it when the form has its `id`. Returns the id. */
export function savePlacement(db: DB, v: Viewer, input: Input): number {
  allow(canSharePlacement(v), "The council has to confirm your account before you can share this.");
  const { id } = parse(z.object({ id: z.coerce.number().int().default(0) }), input), d = parse(Offer, input);
  const values = [d.kind, d.company, d.role, d.year, d.pay, d.way, d.rounds, d.tips];
  if (id) {
    const p = one<Placement>(db, "select * from placements where id = ? and status = 'open'", id);
    allow(!!p && ownsPlacement(v, p), "Only the person who shared this can change it.");
    run(db, "update placements set kind = ?, company = ?, role = ?, year = ?, pay = ?, way = ?, rounds = ?, tips = ? where id = ?", ...values, id);
    return id;
  }
  if (one<{ n: number }>(db, "select count(*) n from placements where user_id = ? and status = 'open'", v.user.id)!.n >= MAX_SHARED) throw new UserError(`You have already shared ${MAX_SHARED} offers. Remove one first.`);
  return Number(run(db, "insert into placements (kind, company, role, year, pay, way, rounds, tips, user_id) values (?,?,?,?,?,?,?,?,?)", ...values, v.user.id).lastInsertRowid);
}

export function removePlacement(db: DB, v: Viewer, input: Input) {
  const { id } = parse(z.object({ id: z.coerce.number().int() }), input), p = one<Placement>(db, "select * from placements where id = ? and status = 'open'", id);
  allow(!!p && ownsPlacement(v, p), "Only the person who shared this can remove it.");
  run(db, "delete from placements where id = ?", id);
  audit(db, v.user.id, "Removed own placement", `placement ${id}`);
}
