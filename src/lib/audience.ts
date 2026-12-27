import { one, type DB, type User } from "./db";
import { isVerified, type Viewer } from "./permissions";

// Who may see something a person shares. One rule for plans, moments and profile details.
export const AUDIENCES = { everyone: "Everyone on Student Connect", connections: "My connections", circle: "My close circle", me: "Only me" } as const;
export type Audience = keyof typeof AUDIENCES;

const n = (id: number) => { if (!Number.isSafeInteger(id)) throw new Error("bad id"); return id; };
/** SQL: these two people are connected. */
export const connectedSql = (a: string, b: string) => `exists (select 1 from talks t_ where t_.status = 'accepted' and ((t_.from_id = ${a} and t_.to_id = ${b}) or (t_.from_id = ${b} and t_.to_id = ${a})))`;
/** SQL: neither has blocked the other. */
export const notBlockedSql = (a: string, b: string) => `not exists (select 1 from blocks b_ where (b_.user_id = ${a} and b_.blocked_id = ${b}) or (b_.user_id = ${b} and b_.blocked_id = ${a}))`;
/**
 * SQL condition: `me` may see a row that belongs to `owner` with this audience. Use it in every list, so nothing hidden leaves the database.
 * `owner` and `audience` are column names written in code, never values from a person.
 */
export const visibleSql = (owner: string, audience: string, me: number) => `(${owner} = ${n(me)} or (${notBlockedSql(owner, String(me))} and (
  ${audience} = 'everyone' or (${audience} = 'connections' and ${connectedSql(owner, String(me))})
  or (${audience} = 'circle' and exists (select 1 from circle c_ where c_.owner_id = ${owner} and c_.member_id = ${me})))))`;

export function canSee(db: DB, v: Viewer | null, ownerId: number, audience: string): boolean {
  if (!isVerified(v)) return false;
  return !!one(db, `select 1 from (select ? owner, ? audience) x where ${visibleSql("x.owner", "x.audience", v.user.id)}`, ownerId, audience);
}

export const isConnected = (db: DB, a: number, b: number) => a !== b && !!one(db, `select 1 where ${connectedSql(String(n(a)), String(n(b)))} and ${notBlockedSql(String(n(a)), String(n(b)))}`);

// Profile details that a person can keep to fewer people. Birthday and home city start hidden from everyone.
export const PRIVATE_DETAILS = { birthday: "Birthday (day and month)", city: "Home city", bio: "About me", clubs: "My clubs", interests: "Interests" } as const;
export type Detail = keyof typeof PRIVATE_DETAILS;
const START: Record<Detail, Audience> = { birthday: "me", city: "me", bio: "everyone", clubs: "everyone", interests: "everyone" };
export const privacyOf = (u: Pick<User, "privacy">): Record<Detail, Audience> => ({ ...START, ...(JSON.parse(u.privacy) as Partial<Record<Detail, Audience>>) });
/** SQL: the audience a person chose for one detail. `u` is the users alias. */
export const detailSql = (u: string, detail: Detail) => `coalesce(json_extract(${u}.privacy, '$.${detail}'), '${START[detail]}')`;
