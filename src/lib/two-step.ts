import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { allow, type Result } from "./act";
import { inCouncil } from "./council";
import { audit, notify, one, run, type DB, type User } from "./db";
import { canResetPassword, isCouncil, type Viewer } from "./permissions";
import { lock, unlock } from "./secrets";
import { isOn, openStep } from "./sessions";
import { checkCode, sendCode } from "./signup";

// The second step at sign-in for people with a council post: 6 numbers from an authenticator app (RFC 6238), or a one-time spare code.
// Not only the council pages wait for it. Until the step is done, `sessionViewer` in sessions.ts hides the powers from every rule in the app.

type Input = FormData | Record<string, unknown>;
type Row = { user_id: number; secret: string; /** The device that is setting it up. Nobody else who knows the password can read the key. */ session: string; on_at: string | null; last_step: number; tries: number; waits: number };
const TRIES = 5, SPARES = 8, LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const typed = (input: Input, name: string) => String((input instanceof FormData ? input.get(name) : input[name]) ?? "").replace(/[\s-]/g, "").toUpperCase();
const stepNow = () => Math.floor(Date.now() / 30_000);

/** The 6 numbers an authenticator app shows for this key in one half minute. */
export function codeAt(secret: string, step: number): string {
  const count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", Buffer.from(secret, "hex")).update(count).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/** The key of the authenticator app. Null when it cannot be opened, for example with a lost server key. Spare codes still work then. */
const secretOf = (r: Row) => unlock(r.secret, `two-step:${r.user_id}`);
/** The key in the letters that authenticator apps read. */
export function keyText(secret: string): string {
  const bits = [...Buffer.from(secret, "hex")].map(b => b.toString(2).padStart(8, "0")).join("");
  return bits.match(/.{5}/g)!.map(b => LETTERS[parseInt(b, 2)]).join("");
}
export const appLink = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`Student Connect:${email}`)}?secret=${keyText(secret)}&issuer=${encodeURIComponent("Student Connect")}`;

const rowOf = (db: DB, userId: number) => one<Row>(db, "select user_id, secret, session, on_at, last_step, tries, coalesce(datetime(wait_until) > datetime('now'), 0) waits from two_steps where user_id = ?", userId);
export const needsTwoStep = (v: Viewer) => !!v.locked || isCouncil(v);

// Checking a code. Problems are returned and never thrown, so the count of wrong tries is kept. Do not call these inside `act`.

function wrongCode(db: DB, row: Row | undefined, code: string): string | null {
  if (!row?.on_at) return "Two-step sign-in is not on for this account.";
  if (row.waits) return "Too many wrong tries. Try again in 15 minutes.";
  const now = stepNow(), secret = secretOf(row);
  if (!secret) console.error("A two-step key cannot be opened. Check SC_SECRET_KEYS.");
  // One half minute early or late is fine, for phones whose clock is a little off. A code that was used once never works again.
  const step = secret && /^\d{6}$/.test(code) ? [now, now - 1, now + 1].find(s => s > row.last_step && codeAt(secret, s) === code) : undefined;
  if (step) run(db, "update two_steps set last_step = ?, tries = 0, wait_until = null where user_id = ?", step, row.user_id);
  else if (code.length === 10 && run(db, "delete from spare_codes where user_id = ? and code_hash = ?", row.user_id, sha(code)).changes) {
    run(db, "update two_steps set tries = 0, wait_until = null where user_id = ?", row.user_id);
    const left = sparesLeft(db, row.user_id);
    notify(db, row.user_id, `A spare code was used to sign in. You have ${left} left. If this was not you, change your password now.`, "/two-step");
  } else {
    const last = row.tries + 1 >= TRIES;
    run(db, `update two_steps set tries = ?, wait_until = ${last ? "datetime('now', '+15 minutes')" : "null"} where user_id = ?`, last ? 0 : row.tries + 1, row.user_id);
    return last ? "Too many wrong tries. Try again in 15 minutes." : "That code is not right. Use the newest one in your app.";
  }
  return null;
}
export const sparesLeft = (db: DB, userId: number) => one<{ n: number }>(db, "select count(*) n from spare_codes where user_id = ?", userId)!.n;

/** The second step of signing in. */
export function passStep(db: DB, key: string, input: Input): Result {
  const userId = openStep(db, key);
  if (!userId) return { error: "Sign in with your password first." };
  const error = wrongCode(db, rowOf(db, userId), typed(input, "code"));
  if (error) return { error };
  run(db, "update sessions set second = 1 where token = ?", key);
  return { ok: "You are signed in." };
}

// Setting it up

/** Makes a key and sends a code to the person's email, so a stolen password alone cannot set this up. */
export function startSetUp(db: DB, v: Viewer, key: string): string {
  allow(needsTwoStep(v), "Two-step sign-in is for people with a council post.");
  allow(!isOn(db, v.user.id), "Two-step sign-in is already on.");
  sendCode(db, v.user.id, v.user.email, "If you did not set up two-step sign-in on Student Connect, someone knows your password. Change it now.");
  run(db, "insert or replace into two_steps (user_id, secret, session) values (?, ?, ?)", v.user.id, lock(randomBytes(20).toString("hex"), `two-step:${v.user.id}`), key);
  return "We sent a code to your email.";
}
export const setUpKey = (db: DB, v: Viewer, key: string) => { const r = needsTwoStep(v) ? rowOf(db, v.user.id) : undefined; return r && !r.on_at && r.session === key ? secretOf(r) : null; };

/** Turns it on and returns the spare codes, one per line. They are shown this one time. */
export function finishSetUp(db: DB, v: Viewer, key: string, input: Input): Result {
  const secret = setUpKey(db, v, key), code = typed(input, "app"), now = stepNow();
  if (!secret) return { error: "Open this page again and start from the first step." };
  const step = [now, now - 1, now + 1].find(s => codeAt(secret, s) === code);
  if (!step) return { error: "The code from the app is not right. Use the newest one, and check that your phone shows the right time." };
  const error = checkCode(db, v.user.id, typed(input, "email"));
  if (error) return { error: `Code from your email: ${error}` };
  run(db, "update two_steps set on_at = datetime('now'), last_step = ? where user_id = ?", step, v.user.id);
  const codes = Array.from({ length: SPARES }, () => Array.from({ length: 10 }, () => LETTERS[randomInt(32)]).join(""));
  run(db, "delete from spare_codes where user_id = ?", v.user.id);
  for (const c of codes) run(db, "insert into spare_codes (user_id, code_hash) values (?, ?)", v.user.id, sha(c));
  run(db, "update sessions set second = 1 where token = ? and user_id = ?", key, v.user.id);
  run(db, "delete from sessions where user_id = ? and token != ?", v.user.id, key);
  audit(db, v.user.id, "Turned on two-step sign-in", `user ${v.user.id}`);
  notify(db, v.user.id, "Two-step sign-in is on. Your other devices are signed out.", "/two-step");
  return { ok: codes.map(c => `${c.slice(0, 5)}-${c.slice(5)}`).join("\n") };
}

const erase = (db: DB, userId: number) => { for (const t of ["two_steps", "spare_codes"]) run(db, `delete from ${t} where user_id = ?`, userId); };

/** For a new phone: turn it off with a code, then set it up again. */
export function turnOff(db: DB, v: Viewer, input: Input): Result {
  const error = wrongCode(db, rowOf(db, v.user.id), typed(input, "code"));
  if (error) return { error };
  erase(db, v.user.id);
  run(db, "update sessions set second = 0 where user_id = ?", v.user.id);
  audit(db, v.user.id, "Turned off two-step sign-in", `user ${v.user.id}`);
  notify(db, v.user.id, "Two-step sign-in is off. Your council tools stay closed until you set it up again.", "/two-step");
  return { ok: "Two-step sign-in is off." };
}

/** For someone who lost the phone and the spare codes. The same people who can give them a new password can do this. */
export function clearFor(db: DB, v: Viewer, personId: number): string {
  allow(canResetPassword(v, personId, inCouncil(db, personId)), "You cannot do this for this account.");
  const p = one<Pick<User, "name">>(db, "select name from users where id = ?", personId);
  allow(!!p && isOn(db, personId), "Two-step sign-in is not on for this account.");
  erase(db, personId);
  run(db, "delete from sessions where user_id = ?", personId);
  audit(db, v.user.id, "Turned off two-step sign-in for someone", `user ${personId}`);
  notify(db, personId, "The council turned off two-step sign-in for you. If you did not ask for it, tell them at once.", "/two-step");
  return `Two-step sign-in is off for ${p.name}. They set it up again after they sign in.`;
}
