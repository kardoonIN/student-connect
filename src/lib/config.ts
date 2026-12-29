import path from "node:path";
import { goodKeys } from "./secrets";
import { smtpSettings } from "./smtp-settings";

type Env = Record<string, string | undefined>;
/** A production build that runs on someone's own PC for testing. */
const isLocal = (env: Env) => env.NODE_ENV !== "production" || env.SC_LOCAL === "1";

/** Sign in as a sample person without a password, and see letters on the screen. Never on a public server. */
export const demoAllowed = (env: Env = process.env) => env.NODE_ENV !== "production" || (isLocal(env) && env.SC_DEMO === "1");
/** The sign-in cookie travels only over https, except on a PC. */
export const cookieSecure = (env: Env = process.env) => !isLocal(env);

/** Why this server must not open to the public yet. Empty when it may start. */
export function startProblems(env: Env = process.env): string[] {
  if (isLocal(env)) return [];
  const out: string[] = [], data = env.SC_DATA_DIR, copies = env.SC_BACKUP_DIR;
  try { smtpSettings(env); } catch { out.push("SMTP is enabled but incomplete. Check the SC_SMTP settings."); }
  if (env.SC_DEMO === "1") out.push("SC_DEMO is on. It lets anyone sign in as a sample person.");
  if (!goodKeys(env.SC_SECRET_KEYS)) out.push("SC_SECRET_KEYS is missing or not in the right form.");
  if (!data) out.push("SC_DATA_DIR is missing. It says where the database and uploads are.");
  if (!copies || (data && !path.relative(data, copies).startsWith("..") && !path.isAbsolute(path.relative(data, copies)))) out.push("SC_BACKUP_DIR is missing or inside the data folder. Copies belong on another disk.");
  return out;
}
