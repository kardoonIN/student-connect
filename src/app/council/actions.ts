"use server";
import { act, allow, type Result } from "@/lib/act";
import { decideReport } from "@/lib/chat";
import { decideClub } from "@/lib/clubs";
import * as council from "@/lib/council";
import { decideFlag, type FlagKind } from "@/lib/flags";
import { one } from "@/lib/db";
import { decideDetailChange, decideWomen } from "@/lib/people";
import { deletePhoto } from "@/lib/photos";
import { createReset } from "@/lib/reset";
import * as roles from "@/lib/roles";
import { clearFor } from "@/lib/two-step";

export async function decideAccount(_: Result, form: FormData) { return act((db, v) => council.decideAccount(db, v, form)); }
export async function setSuspended(_: Result, form: FormData) { return act((db, v) => council.setSuspended(db, v, form)); }
export async function decideEvent(_: Result, form: FormData) { return act((db, v) => council.decideEvent(db, v, form)); }
export async function decidePaper(_: Result, form: FormData) { return act((db, v) => council.decidePaper(db, v, form)); }
export async function makeReset(_: Result, form: FormData): Promise<Result> {
  let link = "";
  const r = await act((db, v) => { link = createReset(db, v, Number(form.get("id"))); });
  return r?.ok ? { ok: link } : r;
}
export async function clearTwoStep(_: Result, form: FormData) { return act((db, v) => clearFor(db, v, Number(form.get("id")))); }
export async function decideFlagged(_: Result, form: FormData) {
  const kind = form.get("kind") as FlagKind, id = Number(form.get("id")), yes = form.get("decision") === "yes";
  let photo: string | null | undefined;
  const r = await act((db, v) => {
    if ((kind === "post" || kind === "listing") && yes) photo = one<{ photo: string | null }>(db, `select photo from ${kind === "post" ? "posts" : "listings"} where id = ?`, id)?.photo;
    return decideFlag(db, v, kind, id, yes);
  });
  if (r?.ok && photo) deletePhoto(photo);
  return r;
}
/** With `from`, the post passes from the person who has it to the new one. */
export async function giveRole(_: Result, form: FormData) { return act((db, v) => (form.get("from") ? roles.handOver : roles.giveRole)(db, v, form)); }
export async function endRole(_: Result, form: FormData) { return act((db, v) => roles.endRole(db, v, form)); }
export async function decideDetail(_: Result, form: FormData) { return act((db, v) => decideDetailChange(db, v, Number(form.get("id")), form.get("decision") === "yes")); }
export async function decideWoman(_: Result, form: FormData) { return act((db, v) => decideWomen(db, v, Number(form.get("id")), form.get("decision") === "yes")); }

export async function decideMessage(_: Result, form: FormData) {
  return act((db, v) => decideReport(db, v, Number(form.get("id")), form.get("decision") === "yes"));
}
export async function decideNewClub(_: Result, form: FormData) {
  const yes = form.get("decision") === "yes", note = String(form.get("note") ?? "").trim().slice(0, 500);
  return act((db, v) => {
    allow(yes || !!note, "Write a short reason. The person will see it.");
    return decideClub(db, v, Number(form.get("id")), yes, note);
  });
}
