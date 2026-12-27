"use server";
import { act, UserError } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { letIn, lookUp, reopenPass, type Found } from "@/lib/passes";

export async function check(text: string, at: string): Promise<{ found: Found } | { error: string }> {
  const v = await requireViewer();
  try { return { found: lookUp(getDb(), v, String(text).slice(0, 300), String(at)) }; }
  catch (e) { if (e instanceof UserError) return { error: e.message }; console.error(e); return { error: "Something went wrong. Please try again." }; }
}
export async function enter(code: string, at: string) { return act((db, v) => letIn(db, v, String(code), String(at))); }
export async function reopen(code: string) { return act((db, v) => reopenPass(db, v, String(code))); }
