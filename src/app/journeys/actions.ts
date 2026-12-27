"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import * as plans from "@/lib/plans";

// Journeys and outings are both plans, so both use these.
async function create(kind: "journey" | "outing", form: FormData): Promise<Result> {
  let id = 0;
  const r = await act((db, v) => { id = plans.createPlan(db, v, kind, form); });
  if (r?.error) return r;
  redirect(`/${kind === "journey" ? "journeys" : "outings"}/${id}`);
}
export async function shareJourney(_: Result, form: FormData) { return create("journey", form); }
export async function startOuting(_: Result, form: FormData) { return create("outing", form); }
export async function join(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => plans.joinPlan(db, v, form));
  return { ...r, big: !!r?.ok?.startsWith("You are in") };
}
export async function leave(_: Result, form: FormData) { return act((db, v) => plans.leavePlan(db, v, form)); }
export async function answer(_: Result, form: FormData) { return act((db, v) => plans.answerPlanAsk(db, v, form)); }
export async function remove(_: Result, form: FormData) { return act((db, v) => plans.removeFromPlan(db, v, form)); }
export async function save(_: Result, form: FormData) { return act((db, v) => plans.updatePlan(db, v, form)); }
export async function setOpen(_: Result, form: FormData) { return act((db, v) => plans.setPlanOpen(db, v, form)); }
export async function cancel(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => plans.cancelPlan(db, v, form));
  if (r?.error) return r;
  redirect(form.get("kind") === "outing" ? "/outings" : "/journeys");
}
