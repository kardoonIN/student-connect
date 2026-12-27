"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Result } from "@/lib/act";
import { parse, transact, UserError } from "@/lib/act";
import { demoAllowed, endSession, startSession } from "@/lib/auth";
import { isOn } from "@/lib/sessions";
import { getDb, one, type User } from "@/lib/db";
import { checkPassword } from "@/lib/password";
import { register as createAccount } from "@/lib/signup";

// shortcut: kept in this server's memory, move to a shared store when there is more than one server.
const tries = new Map<string, { n: number; until: number }>();
const LIMIT = 5, WAIT = 15 * 60_000;

/** Only a path inside this site. Anything else goes to Home. */
const safeNext = (form: FormData) => { const n = String(form.get("next") ?? ""); return /^(\/[\w-]+)+$/.test(n) ? n : "/"; };

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export async function signIn(_: Result, form: FormData): Promise<Result> {
  let to: string;
  try {
    const d = parse(z.object({ email, password: z.string().min(1, "Enter your password.").max(200) }), form);
    const t = tries.get(d.email);
    if (t && t.n >= LIMIT && t.until > Date.now()) return { error: "Too many wrong attempts. Try again in 15 minutes." };
    const user = one<User>(getDb(), "select * from users where email = ?", d.email);
    if (!checkPassword(d.password, user?.password_hash)) {
      tries.set(d.email, { n: (t && t.until > Date.now() ? t.n : 0) + 1, until: Date.now() + WAIT });
      return { error: "That email and password do not match." };
    }
    tries.delete(d.email);
    const next = safeNext(form), open = await startSession(user!.id);
    to = open ? `/two-step?next=${encodeURIComponent(next)}` : user!.email_ok || user!.suspended ? next : "/verify";
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  redirect(to);
}

/** Makes the account and sends the code. The next step is on /verify. */
export async function register(_: Result, form: FormData): Promise<Result> {
  try {
    const db = getDb();
    await startSession(transact(db, () => createAccount(db, form)));
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  redirect("/verify");
}

export async function signInAsSample(form: FormData) {
  if (!demoAllowed()) return;
  const user = one<User>(getDb(), "select * from users where id = ? and email like '%@sample.test'", Number(form.get("id")));
  // A sample person has no password, so the first step is already skipped. The second one is asked only if you turned it on for them.
  const open = user && await startSession(user.id, !isOn(getDb(), user.id));
  redirect(open ? "/two-step" : safeNext(form));
}

export async function signOut() {
  await endSession();
  redirect("/");
}
