"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { postNotice, takeDownNotice } from "@/lib/notices";

export async function addNotice(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => postNotice(db, v, form));
  if (r?.error) return r;
  redirect("/notices");
}
export async function takeDown(_: Result, form: FormData) { return act((db, v) => takeDownNotice(db, v, Number(form.get("id")))); }
