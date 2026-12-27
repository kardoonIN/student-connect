import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cookieSecure } from "./config";
import { getDb, run } from "./db";
import { deviceName } from "./devices";
import type { Viewer } from "./permissions";
import { isOn, openStep, sessionViewer } from "./sessions";

const COOKIE = "iet_session";
const DAYS = 30;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** `second` is for people who need no second step because they gave no password, such as sample people. Returns true if the second step is still open. */
export async function startSession(userId: number, second = false): Promise<boolean> {
  const token = randomBytes(32).toString("hex");
  const db = getDb();
  run(db, "delete from sessions where datetime(expires_at) < datetime('now')");
  run(db, "insert into sessions (token, user_id, expires_at, second, device, seen_at) values (?, ?, datetime('now', ?), ?, ?, datetime('now'))", sha(token), userId, `+${DAYS} days`, second ? 1 : 0, deviceName((await headers()).get("user-agent")));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400,
    secure: cookieSecure(),
  });
  return !second && isOn(db, userId);
}

/** The stored name of the session in use, or an empty text. */
export async function sessionKey() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sha(token) : "";
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) run(getDb(), "delete from sessions where token = ?", sha(token));
  jar.delete(COOKIE);
}

/** The signed-in person, or null. Loaded once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const key = await sessionKey();
  return key ? sessionViewer(getDb(), key) : null;
});
/** The password was right, and the code from the phone is still missing. */
export async function stepIsOpen(): Promise<boolean> {
  const key = await sessionKey();
  return !!key && openStep(getDb(), key) !== null;
}

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(await stepIsOpen() ? "/two-step" : "/signin");
  return v;
}

export { demoAllowed } from "./config";
