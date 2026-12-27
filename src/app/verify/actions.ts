"use server";
import { revalidatePath } from "next/cache";
import { act, type Result } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { changeEmail, confirmEmail, newCode } from "@/lib/signup";

/** Not through `act`: a wrong code has to be counted, and `act` would undo the count. */
export async function enterCode(_: Result, form: FormData): Promise<Result> {
  const r = confirmEmail(getDb(), await requireViewer(), form);
  if (r?.ok) revalidatePath("/", "layout");
  return r;
}
export async function sendAgain(): Promise<Result> { return act(newCode); }
export async function otherEmail(_: Result, form: FormData): Promise<Result> { return act((db, v) => changeEmail(db, v, form)); }
