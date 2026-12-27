"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { removePlacement, savePlacement } from "@/lib/placements";

export async function save(_: Result, form: FormData): Promise<Result> {
  let id = 0;
  const r = await act((db, v) => { id = savePlacement(db, v, form); });
  if (r?.error) return r;
  redirect(`/placements/${id}`);
}
export async function remove(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => removePlacement(db, v, form));
  if (r?.error) return r;
  redirect("/placements?show=seniors");
}
