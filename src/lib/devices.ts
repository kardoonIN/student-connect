import { allow, UserError } from "./act";
import { all, audit, notify, run, type DB } from "./db";
import type { Viewer } from "./permissions";

/** A few words such as "Chrome on Windows". Only for the person's own list, so they can tell their devices apart. */
export function deviceName(agent: string | null): string {
  const a = agent ?? "", app = /Edg/.test(a) ? "Edge" : /OPR|Opera/.test(a) ? "Opera" : /SamsungBrowser/.test(a) ? "Samsung Internet" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : "A browser";
  const on = /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android" : /Windows/.test(a) ? "Windows" : /Mac OS/.test(a) ? "a Mac" : /Linux/.test(a) ? "Linux" : "";
  return on ? `${app} on ${on}` : app;
}
/** `id` is only a row number. The secret name of the session never leaves the server. */
export type Device = { id: number; device: string; seen_at: string; here: number };
export const devices = (db: DB, v: Viewer, key: string) => all<Device>(db,
  "select rowid id, device, seen_at, token = ? here from sessions where user_id = ? and datetime(expires_at) > datetime('now') order by here desc, datetime(seen_at) desc", key, v.user.id);
export function signOutDevice(db: DB, v: Viewer, key: string, which: string): string {
  if (which === "others") {
    const { changes } = run(db, "delete from sessions where user_id = ? and token != ?", v.user.id, key);
    if (!changes) throw new UserError("You are signed in only here.");
    audit(db, v.user.id, "Signed out other devices", `user ${v.user.id}`);
    notify(db, v.user.id, "Your other devices are signed out.", "/me#devices");
    return "Your other devices are signed out.";
  }
  allow(run(db, "delete from sessions where rowid = ? and user_id = ? and token != ?", Number(which) || 0, v.user.id, key).changes > 0, "This device is no longer signed in.");
  return "Signed out there.";
}
