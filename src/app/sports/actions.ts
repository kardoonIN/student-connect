"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { moveMatch, saveMatch, tapScore, typeScore } from "@/lib/sports";

export async function add(_: Result, form: FormData): Promise<Result> {
  let id = 0;
  const r = await act((db, v) => { id = saveMatch(db, v, form); });
  if (r?.error) return r;
  redirect(`/sports/${id}`);
}
export async function edit(_: Result, form: FormData) { return act((db, v) => { saveMatch(db, v, form); return "Details saved."; }); }
export async function tap(_: Result, form: FormData) { return act((db, v) => tapScore(db, v, form)); }
export async function type(_: Result, form: FormData) { return act((db, v) => typeScore(db, v, form)); }
export async function move(_: Result, form: FormData) { return act((db, v) => moveMatch(db, v, form)); }
