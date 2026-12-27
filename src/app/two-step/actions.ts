"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { act, transact, type Result } from "@/lib/act";
import { requireViewer, sessionKey } from "@/lib/auth";
import { getDb } from "@/lib/db";
import * as two from "@/lib/two-step";

export async function start(): Promise<Result> { const key = await sessionKey(); return act((db, v) => two.startSetUp(db, v, key)); }

// Not through `act`: a wrong code has to be counted, and `act` would undo the count.
/** Does not refresh the page, because the spare codes in the answer are shown only once. `done` goes on from there. */
export async function finish(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), key = await sessionKey(), db = getDb();
  return transact(db, () => two.finishSetUp(db, v, key, form));
}
export async function done() { revalidatePath("/", "layout"); redirect("/council"); }

export async function pass(_: Result, form: FormData): Promise<Result> {
  const key = await sessionKey(), db = getDb(), r = transact(db, () => two.passStep(db, key, form)), next = String(form.get("next") ?? "");
  if (!r?.ok) return r;
  revalidatePath("/", "layout");
  redirect(/^(\/[\w-]+)+$/.test(next) ? next : "/");
}
export async function off(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), db = getDb(), r = transact(db, () => two.turnOff(db, v, form));
  if (r?.ok) revalidatePath("/", "layout");
  return r;
}
