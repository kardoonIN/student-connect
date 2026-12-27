"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import * as g from "@/lib/guide";

export async function like(_: Result, form: FormData) { return act((db, v) => g.saveInterests(db, v, form)); }
export async function follow(_: Result, form: FormData) { return act((db, v) => g.followClubs(db, v, form)); }
export async function skip(_: Result, form: FormData): Promise<Result> {
  const step = String(form.get("step")), r = await act((db, v) => g.passOver(db, v, step));
  if (r?.ok && step === "all") redirect("/");
  return r;
}
/** Opens the class chat, or the alumni chat, and counts the step as done. */
export async function meet(): Promise<Result> {
  let chat = "";
  const r = await act((db, v) => { chat = g.firstChat(db, v); return g.passOver(db, v, "class"); });
  if (r?.ok) redirect(`/chat/${chat}`);
  return r;
}
