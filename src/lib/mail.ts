import { randomUUID } from "node:crypto";
import { all, one, run, type DB } from "./db";
import { lock, unlock } from "./secrets";
import { smtpSettings } from "./smtp-settings";

/** Called inside the same transaction as creation of the verification code. */
export function sendMail(db: DB, userId: number, to: string, subject: string, body: string) {
  const delivery = smtpSettings();
  // Retain the rate-limit record even after delivery. Only a local preview needs the code here.
  run(db, "insert into outbox (to_email, subject, body) values (?, ?, ?)", to, subject, delivery ? "" : body);
  if (!delivery) return;
  const id = randomUUID();
  run(db, "insert into verification_mail (id, user_id, recipient, subject, payload) values (?, ?, ?, ?, ?)",
    id, userId, to, subject, lock(body, `verification:${id}:${userId}:${to}`));
}

export const lastMail = (db: DB, to: string) => all<{ subject: string; body: string }>(db, "select subject, body from outbox where to_email = ? order by id desc limit 1", to)[0];

type Job = { id: string; user_id: number; recipient: string; subject: string; payload: string; attempts: number };
export type Deliver = (message: { id: string; to: string; subject: string; text: string }) => Promise<void>;
const delays = [30, 120, 300];

/** Claim one due row atomically. Do not keep a database transaction open during network I/O. */
export async function deliverNext(db: DB, deliver: Deliver): Promise<boolean> {
  run(db, `delete from verification_mail where not exists (
    select 1 from email_codes c join users u on u.id = c.user_id
    where c.user_id = verification_mail.user_id and u.email = verification_mail.recipient
    and u.suspended = 0 and c.expires_at > datetime('now') and c.tries < 5
  ) or (attempts >= 4 and due_at <= datetime('now'))`);
  const job = one<Job>(db, `update verification_mail set attempts = attempts + 1, due_at = datetime('now', '+2 minutes')
    where id = (select id from verification_mail where due_at <= datetime('now') and attempts < 4
                order by due_at, id limit 1) returning *`);
  if (!job) return false;
  const text = unlock(job.payload, `verification:${job.id}:${job.user_id}:${job.recipient}`);
  try {
    if (!text) throw new Error("Invalid verification message");
    await deliver({ id: job.id, to: job.recipient, subject: job.subject, text });
  } catch (error) {
    const { responseCode, code } = (error ?? {}) as { responseCode?: number; code?: string };
    const transient = responseCode ? responseCode >= 400 && responseCode < 500 :
      ["ECONNECTION", "ETIMEDOUT", "ECONNRESET", "ESOCKET", "EDNS", "EAI_AGAIN", "ECONNREFUSED"].includes(code ?? "");
    const delay = delays[job.attempts - 1];
    if (transient && delay) {
      run(db, "update verification_mail set due_at = datetime('now', ?) where id = ? and attempts = ?",
        `+${delay} seconds`, job.id, job.attempts);
      return true;
    }
    // SMTP diagnostics can contain the recipient or credentials.
    console.error("Verification email delivery stopped after attempt", job.attempts);
  }
  run(db, "delete from verification_mail where id = ? and attempts = ?", job.id, job.attempts);
  return true;
}
