"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { proposeClub } from "@/lib/clubs";

export async function propose(_: Result, form: FormData): Promise<Result> {
  let slug = "";
  const result = await act((db, v) => { slug = proposeClub(db, v, form); });
  if (result?.error) return result;
  redirect(`/clubs/${slug}`);
}
