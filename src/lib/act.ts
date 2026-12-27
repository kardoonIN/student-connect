import { revalidatePath } from "next/cache";
import type { ZodType } from "zod";
import { requireViewer } from "./auth";
import { getDb, type DB } from "./db";
import type { Viewer } from "./permissions";

/** `big` marks a moment worth celebrating, such as joining an event. The form then fills the screen with a tick. */
export type Result = { ok?: string; error?: string; big?: boolean } | null;

/** A problem the person can understand and fix. Its message is shown on screen. */
export class UserError extends Error {}
export function allow(ok: boolean, message = "You do not have permission to do this."): asserts ok {
  if (!ok) throw new UserError(message);
}

/** Checks form input. The first problem becomes the message. */
export function parse<T>(schema: ZodType<T>, form: FormData | Record<string, unknown>): T {
  const r = schema.safeParse(form instanceof FormData ? Object.fromEntries(form) : form);
  if (!r.success) throw new UserError(r.error.issues[0].message);
  return r.data;
}

export function transact<T>(db: DB, fn: () => T): T {
  db.exec("begin immediate");
  try {
    const out = fn();
    db.exec("commit");
    return out;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}

/** Runs a change for the signed-in person: all of it is saved, or none of it. Returns a message for the form. */
export async function act(fn: (db: DB, v: Viewer) => string | void, big = false): Promise<Result> {
  const v = await requireViewer();
  const db = getDb();
  try {
    const ok = transact(db, () => fn(db, v));
    revalidatePath("/", "layout");
    return { ok: ok ?? "Saved.", big };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong and nothing was saved. Please try again." };
  }
}
