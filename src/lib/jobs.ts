import { transact } from "./act";
import { backupDaily } from "./backup";
import { startProblems } from "./config";
import { all, DATA_DIR, getDb, run, type DB } from "./db";
import { nowIST } from "./format";
import { isOldLock, lock, unlock } from "./secrets";
import { moveQueue } from "./waitlist";
import { smtpSettings } from "./smtp-settings";
import { startDelivery } from "./smtp";

// Work that has to happen even when nobody opens a page. Each job is safe to run twice.

/** Places in full events go to the next person when someone drops out or an offer runs out. */
export function moveQueues(db: DB) {
  for (const { id } of all<{ id: number }>(db, "select distinct e.id from event_waits w join events e on e.id = w.event_id where e.starts_at > ?", nowIST())) transact(db, () => moveQueue(db, id));
}
/** After a new key is put first, everything is locked again with it. The old key can go once this has run. */
export function lockAgain(db: DB) {
  for (const r of all<{ user_id: number; secret: string }>(db, "select user_id, secret from two_steps").filter(r => isOldLock(r.secret))) {
    const open = unlock(r.secret, `two-step:${r.user_id}`);
    if (open) run(db, "update two_steps set secret = ? where user_id = ?", lock(open, `two-step:${r.user_id}`), r.user_id);
  }
}

const JOBS: Record<string, (db: DB) => void> = {
  backup: db => { backupDaily(db, DATA_DIR); },
  queues: moveQueues,
  sessions: db => { run(db, "delete from sessions where datetime(expires_at) < datetime('now')"); },
};
/** One broken job never stops the others, and never the app. */
export function runJobs(db: DB) {
  for (const [name, job] of Object.entries(JOBS)) try { job(db); } catch (e) { console.error(`The job "${name}" failed.`, e); }
}

/** Runs once when the server starts, from src/instrumentation.ts. */
export function start() {
  const bad = startProblems();
  if (bad.length) {
    console.error(["Student Connect did not start, because it is not safe to open it yet:", ...bad.map(b => `- ${b}`), "To try a production build on your own PC, set SC_LOCAL=1."].join("\n"));
    process.exit(1); // An error thrown here would only be logged, and the server would stay up.
  }
  const db = getDb();
  lockAgain(db);
  const settings = smtpSettings();
  if (settings) startDelivery(db, settings);
  runJobs(db);
  setInterval(() => runJobs(getDb()), 60_000).unref();
}
