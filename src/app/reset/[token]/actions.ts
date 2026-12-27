"use server";
import { redirect } from "next/navigation";
import { transact, UserError, type Result } from "@/lib/act";
import { startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { applyReset } from "@/lib/reset";

export async function setPassword(_: Result, form: FormData): Promise<Result> {
  const db = getDb();
  let open: boolean;
  try {
    open = await startSession(transact(db, () => applyReset(db, String(form.get("token")), Object.fromEntries(form))));
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  redirect(open ? "/two-step" : "/");
}
