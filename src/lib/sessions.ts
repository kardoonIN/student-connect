import { one, run, type DB } from "./db";
import { loadViewer, lockCouncil, type Viewer } from "./permissions";

// Kept apart from two-step.ts, because auth.ts needs only this and must not load the rest of the app in a circle.

/** A device that nobody has used for this long is signed out, even if its 30 days are not over. */
const IDLE_DAYS = 14;
type Session = { user_id: number; second: number; is_on: number };
const session = (db: DB, key: string) => one<Session>(db, `select s.user_id, s.second, t.on_at is not null is_on from sessions s left join two_steps t on t.user_id = s.user_id
  where s.token = ? and datetime(s.expires_at) > datetime('now') and (s.seen_at = '' or datetime(s.seen_at) > datetime('now', '-${IDLE_DAYS} days'))`, key);
/** The person behind a session. Nobody, while the second step is still open. Without council powers, if they have not set the step up yet. */
export function sessionViewer(db: DB, key: string): Viewer | null {
  const s = session(db, key);
  if (!s || (s.is_on && !s.second)) return null;
  // Every few minutes is enough, and keeps reading a page from writing each time.
  run(db, "update sessions set seen_at = datetime('now') where token = ? and (seen_at = '' or datetime(seen_at) < datetime('now', '-5 minutes'))", key);
  const v = loadViewer(db, s.user_id);
  return v && !s.second ? lockCouncil(v) : v;
}
/** Set when the password was right and the second step is still open. */
export function openStep(db: DB, key: string): number | null {
  const s = session(db, key);
  return s?.is_on && !s.second ? s.user_id : null;
}

/** Two-step sign-in is set up and on. */
export const isOn = (db: DB, userId: number) => !!one(db, "select 1 from two_steps where user_id = ? and on_at is not null", userId);
