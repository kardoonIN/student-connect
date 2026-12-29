import { randomInt } from "node:crypto";
import { z } from "zod";
import { allow, parse, UserError, type Result } from "./act";
import { mailProblem, PHONE_HELP, phoneOf } from "./contact";
import { all, audit, one, run, type DB } from "./db";
import { ALUMNI_BRANCHES, BRANCHES, yearsOf } from "./options";
import { sendMail } from "./mail";
import { smtpSettings } from "./smtp-settings";
import { checkPassword, hashPassword } from "./password";
import { eraseAccount } from "./people";
import type { Viewer } from "./permissions";

type Input = FormData | Record<string, unknown>;
const TRIES = 5, LETTERS = 5, SUBJECT = "Your Student Connect code";

const Email = z.string("Enter your email address.").trim().toLowerCase().max(200, "Enter a valid email address.").pipe(z.email("Enter a valid email address."));
const Register = z.object({
  who: z.enum(["1", "2", "3", "4", "alumni"], "Choose your year, or Alumni."),
  branch: z.enum(ALUMNI_BRANCHES, "Choose your branch."),
  name: z.string("Enter your full name.").trim().min(2, "Enter your full name.").max(80, "That name is too long."),
  email: z.string("Enter your email address."), phone: z.string(PHONE_HELP),
  passout_year: z.coerce.number().optional(),
  proof: z.string().trim().max(300, "Keep it under 300 characters.").default(""),
  password: z.string("Choose a password.").min(8, "Use at least 8 characters for your password.").max(200, "That password is too long."),
  listed: z.string().optional(),
  rules: z.literal("on", "Please accept the rules of use."),
});

function goodEmail(raw: string, alumni: boolean) {
  const problem = mailProblem(raw, alumni);
  if (problem) throw new UserError(problem);
  return parse(z.object({ email: Email }), { email: raw }).email;
}

/** One account for each email and each phone. Someone who has not proved the email holds neither, so nobody can keep another person out by signing up with their address. */
function mustBeFree(db: DB, email: string, phone: string) {
  for (const u of all<{ id: number; waiting: number }>(db, "select u.id, u.email_ok = 0 and u.suspended = 0 waiting from users u where u.email = ? or u.phone = ?", email, phone)) {
    // Does not say which of the two is taken.
    if (!u.waiting) throw new UserError("An account with this email or phone number already exists. Try signing in.");
    eraseAccount(db, u.id);
  }
}

export function sendCode(db: DB, userId: number, email: string, note = "If you did not ask to join Student Connect, you can ignore this letter.") {
  if (process.env.NODE_ENV === "production" && process.env.SC_LOCAL !== "1" && !smtpSettings()) {
    throw new UserError("Email verification is unavailable. Please contact the college office.");
  }
  run(db, "delete from outbox where subject = ? and datetime(created_at) < datetime('now', '-1 hour')", SUBJECT);
  const sent = one<{ n: number; recent: number | null }>(db, `select count(*) n, max(datetime(created_at) > datetime('now', '-1 minute')) recent from outbox
    where to_email = ? and subject = ? and datetime(created_at) > datetime('now', '-1 hour')`, email, SUBJECT)!;
  if (sent.n >= LETTERS) throw new UserError("We have sent too many codes to this address. Try again in an hour.");
  if (sent.recent) throw new UserError("We have just sent a code. Wait one minute before you ask for another.");
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  run(db, "insert or replace into email_codes (user_id, code_hash, tries, expires_at) values (?, ?, 0, datetime('now', '+15 minutes'))", userId, hashPassword(code));
  sendMail(db, userId, email, SUBJECT, `Your code is ${code}. It works for 15 minutes.\n\n${note}`);
}

/** Makes an account that can do nothing until the person proves the email and the council confirms them. Returns its id. */
export function register(db: DB, input: Input): number {
  const d = parse(Register, input), alumni = d.who === "alumni", latest = new Date().getFullYear() + 1;
  if (alumni && !(Number.isInteger(d.passout_year) && d.passout_year! >= 1984 && d.passout_year! <= latest)) throw new UserError("Enter the year you passed out, for example 2022.");
  if (!alumni && !BRANCHES.includes(d.branch)) throw new UserError("Choose your branch.");
  if (!alumni && +d.who > yearsOf(d.branch)) throw new UserError(`${d.branch} is a 2-year course. Choose first or second year.`);
  const email = goodEmail(d.email, alumni), phone = phoneOf(d.phone, alumni);
  if (!phone) throw new UserError(PHONE_HELP);
  if (alumni && d.proof.length < 10) throw new UserError("Write one sentence that helps the council check that you studied here.");
  mustBeFree(db, email, phone);
  const id = Number(run(db, `insert into users (name, email, phone, email_ok, password_hash, kind, year, branch, passout_year, listed, terms_at) values (?,?,?,0,?,?,?,?,?,?,datetime('now'))`,
    d.name, email, phone, hashPassword(d.password), alumni ? "alumni" : "student", alumni ? null : +d.who, d.branch, alumni ? d.passout_year! : null, d.listed ? 1 : 0).lastInsertRowid);
  // Kept beside the correction requests, because only the council may read it. "joining" keeps it out of their list of corrections.
  if (alumni) run(db, "insert into detail_changes (user_id, branch, reason, status) values (?, ?, ?, 'joining')", id, d.branch, d.proof);
  sendCode(db, id, email);
  return id;
}

const waitsForCode = (v: Viewer) => !v.user.email_ok && !v.user.suspended;

export function newCode(db: DB, v: Viewer): string {
  allow(waitsForCode(v), "Your email is already confirmed.");
  sendCode(db, v.user.id, v.user.email);
  return "Check your email for the new code. The old one no longer works.";
}

/** For someone who typed the wrong address. Only before the email is proved. */
export function changeEmail(db: DB, v: Viewer, input: Input): string {
  allow(waitsForCode(v), "Your email is already confirmed.");
  const email = goodEmail(String((input instanceof FormData ? input.get("email") : input.email) ?? ""), v.user.kind === "alumni");
  if (email === v.user.email) return newCode(db, v);
  mustBeFree(db, email, "none");
  run(db, "update users set email = ? where id = ?", email, v.user.id);
  sendCode(db, v.user.id, email);
  return `Check ${email} for your code.`;
}

/** Uses up the code from the email. Returns what is wrong and never throws it: `act` would undo the count of wrong tries. Do not call this inside `act`. */
export function checkCode(db: DB, userId: number, code: string): string | null {
  if (!/^\d{6}$/.test(code)) return "Enter the 6 numbers from the email.";
  const row = one<{ code_hash: string; tries: number; live: number }>(db, "select code_hash, tries, datetime(expires_at) > datetime('now') live from email_codes where user_id = ?", userId);
  if (!row?.live) return "This code has run out. Ask for a new one.";
  if (row.tries >= TRIES) return "Too many wrong tries. Ask for a new code.";
  if (!checkPassword(code, row.code_hash)) {
    run(db, "update email_codes set tries = tries + 1 where user_id = ?", userId);
    const left = TRIES - 1 - row.tries;
    return left ? `That code is not right. You can try ${left} more ${left === 1 ? "time" : "times"}.` : "Too many wrong tries. Ask for a new code.";
  }
  run(db, "delete from email_codes where user_id = ?", userId);
  return null;
}

export function confirmEmail(db: DB, v: Viewer, input: Input): Result {
  if (!waitsForCode(v)) return { error: "Your email is already confirmed." };
  const error = checkCode(db, v.user.id, String((input instanceof FormData ? input.get("code") : input.code) ?? "").replace(/\s/g, ""));
  if (error) return { error };
  run(db, "update users set email_ok = 1 where id = ?", v.user.id);
  run(db, "delete from outbox where to_email = ? and subject = ?", v.user.email, SUBJECT);
  return { ok: "Your email is confirmed. The council checks you next.", big: true };
}

/** People who joined before there were rules are asked once. */
export function acceptRules(db: DB, v: Viewer): string {
  allow(!v.user.suspended, "Your account is suspended. Please speak to the student council.");
  if (!v.user.terms_at) {
    run(db, "update users set terms_at = datetime('now') where id = ?", v.user.id);
    audit(db, v.user.id, "Accepted the rules of use", `user ${v.user.id}`);
  }
  return "Thank you. You accepted the rules.";
}
