"use server";
import { redirect } from "next/navigation";
import { act, UserError, type Result } from "@/lib/act";
import { addSlots, decide, giveMarks, giveSlot, invite, removeSlot, saveAudition, sendResults, setAuditionOpen, setCame } from "@/lib/auditions";

/** `to` is where to go next. A new audition gets its own address, so saving again changes it instead of making a second one. */
export async function save(_: Result, form: FormData): Promise<Result & { to?: string } | null> {
  let made = { id: 0, slug: "" }, known = false;
  const draft = form.get("as") === "draft";
  const r = await act((db, v) => {
    let input: Record<string, unknown>;
    try { input = JSON.parse(String(form.get("setup"))); } catch { throw new UserError("Something went wrong. Reload the page and try again."); }
    known = !!input.id;
    const { message, ...out } = saveAudition(db, v, { ...input, draft });
    made = out;
    return message;
  });
  if (!r?.ok) return r;
  const at = `/clubs/${made.slug}/manage/auditions/${made.id}`;
  return { ...r, big: r.ok.startsWith("Audition opened"), to: !draft ? at : known ? undefined : `${at}/edit` };
}
export async function setOpen(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => setAuditionOpen(db, v, Number(form.get("id")), form.get("open") === "1"));
  if (r?.ok === "Draft deleted.") redirect(`/clubs/${encodeURIComponent(String(form.get("club")))}/manage/auditions`);
  return r;
}
/** One form for everything done to several people at once. The pressed button says what. */
export async function people(_: Result, form: FormData) {
  const ids = form.getAll("ids"), [what, value] = String(form.get("do")).split(":"), note = String(form.get("note") ?? "");
  return act((db, v) => (what === "invite" ? invite(db, v, ids, Number(value), note) : decide(db, v, ids, { decision: value, note })));
}
export async function marks(_: Result, form: FormData) { return act((db, v) => giveMarks(db, v, form)); }
export async function slots(_: Result, form: FormData) { return act((db, v) => addSlots(db, v, form)); }
export async function dropSlot(_: Result, form: FormData) { return act((db, v) => removeSlot(db, v, Number(form.get("id")))); }
export async function putInSlot(_: Result, form: FormData) { return act((db, v) => giveSlot(db, v, Number(form.get("id")), Number(form.get("slot")))); }
export async function came(_: Result, form: FormData) { return act((db, v) => setCame(db, v, Number(form.get("id")), form.get("came") === "1")); }
export async function results(_: Result, form: FormData) { return act((db, v) => sendResults(db, v, Number(form.get("id"))), true); }
