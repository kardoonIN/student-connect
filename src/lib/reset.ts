import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { inCouncil } from "./council";
import { audit, notify, one, run, type DB, type User } from "./db";
import { checkPassword, hashPassword } from "./password";
import { canResetPassword, type Viewer } from "./permissions";

const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const Password = z.string().min(8, "Use at least 8 characters for your password.").max(200);

/** A one-time link that lasts 24 hours. The council gives it to the person after checking who they are. An older link stops working. */
export function createReset(db: DB, v: Viewer, personId: number): string {
  allow(canResetPassword(v, personId, inCouncil(db, personId)), "You cannot do this for this account.");
  const p = one<User>(db, "select * from users where id = ? and suspended = 0", personId);
  if (!p) throw new UserError("This account is not active.");
  const token = randomBytes(32).toString("hex");
  run(db, "delete from resets where user_id = ? or datetime(expires_at) < datetime('now')", personId);
  run(db, "insert into resets (token_hash, user_id, created_by, expires_at) values (?, ?, ?, datetime('now', '+1 day'))", sha(token), personId, v.user.id);
  audit(db, v.user.id, "Gave a new password link", `user ${personId}`);
  notify(db, personId, "The council made a new password link for you. If you did not ask for it, tell them at once.", "/me");
  return `/reset/${token}`;
}

export const resetFor = (db: DB, token: string) => one<{ user_id: number; name: string }>(db,
  "select r.user_id, u.name from resets r join users u on u.id = r.user_id where r.token_hash = ? and datetime(r.expires_at) > datetime('now') and u.suspended = 0", sha(token));

/** Sets the password, uses up the link and signs the account out everywhere. */
export function applyReset(db: DB, token: string, input: Record<string, unknown>): number {
  const r = resetFor(db, token);
  if (!r) throw new UserError("This link has expired or was already used. Ask the council for a new one.");
  const { password } = parse(z.object({ password: Password }), input);
  run(db, "update users set password_hash = ? where id = ?", hashPassword(password), r.user_id);
  run(db, "delete from resets where user_id = ?", r.user_id);
  run(db, "delete from sessions where user_id = ?", r.user_id);
  audit(db, r.user_id, "Set a new password", `user ${r.user_id}`);
  return r.user_id;
}

/** Signs out every other device. `session` is the one that stays. */
export function changePassword(db: DB, v: Viewer, input: FormData, session = ""): string {
  const d = parse(z.object({ current: z.string().max(200).default(""), password: Password }), input);
  // Sample people have no password yet, so there is nothing to check for them.
  if (v.user.password_hash && !checkPassword(d.current, v.user.password_hash)) throw new UserError("Your current password is not correct.");
  run(db, "update users set password_hash = ? where id = ?", hashPassword(d.password), v.user.id);
  run(db, "delete from sessions where user_id = ? and token != ?", v.user.id, session);
  audit(db, v.user.id, "Changed own password", `user ${v.user.id}`);
  return "Password changed. Your other devices are signed out.";
}
