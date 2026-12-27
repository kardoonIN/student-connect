"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { act, type Result } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { clashes, type Clash } from "@/lib/clashes";
import { getDb } from "@/lib/db";
import { setHelper } from "@/lib/passes";
import { joinQueue, leaveQueue } from "@/lib/waitlist";
import { cancelEvent, createEvent, editEvent, eventDesks, markHere, slotOf, toggleGoing } from "@/lib/events";

export async function addEvent(_: Result, form: FormData): Promise<Result> {
  let id = 0;
  const r = await act((db, v) => { id = createEvent(db, v, form); });
  if (r?.error) return r;
  redirect(`/events/${id}`);
}
const Look = z.object({ day: z.iso.date(), from: z.iso.time(), to: z.iso.time(), venue: z.string().max(200), fest: z.string().max(80), id: z.string().max(12) });
/** Only reads. For people who can post events, while they fill in the form. */
export async function findClashes(input: Record<string, string>): Promise<Clash[]> {
  const v = await requireViewer(), db = getDb(), d = Look.safeParse(input).data;
  return d && eventDesks(db, v).length ? clashes(db, v, slotOf(db, d), Number(d.id) || 0) : [];
}
export async function change(_: Result, form: FormData) { return act((db, v) => editEvent(db, v, Number(form.get("id")), form)); }
export async function going(_: Result, form: FormData) { return act((db, v) => toggleGoing(db, v, Number(form.get("id")), form.get("going") === "1"), form.get("going") === "1"); }
export async function queue(_: Result, form: FormData) { return act((db, v) => (form.get("in") === "1" ? joinQueue : leaveQueue)(db, v, Number(form.get("id")))); }
export async function cancel(_: Result, form: FormData) { return act((db, v) => cancelEvent(db, v, Number(form.get("id")))); }
export async function here(eventId: number, personId: number, on: boolean) { return act((db, v) => markHere(db, v, Number(eventId), Number(personId), on === true)); }
export async function helper(_: Result, form: FormData) { return act((db, v) => setHelper(db, v, form)); }
