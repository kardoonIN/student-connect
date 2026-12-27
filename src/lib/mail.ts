import { all, run, type DB } from "./db";

// shortcut: letters are kept in the database and shown on a development PC. Connect a real mail service here before students sign up,
// and only after the college says yes, because that sends real email.
export function sendMail(db: DB, to: string, subject: string, body: string) {
  run(db, "insert into outbox (to_email, subject, body) values (?, ?, ?)", to, subject, body);
}
/** The last letter to an address. Only for the notice shown on a development PC. */
export const lastMail = (db: DB, to: string) => all<{ subject: string; body: string }>(db, "select subject, body from outbox where to_email = ? order by id desc limit 1", to)[0];
