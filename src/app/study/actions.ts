"use server";
import { randomBytes } from "node:crypto";
import { act, type Result } from "@/lib/act";
import { setExam } from "@/lib/exam";
import * as study from "@/lib/study";

export async function exam(_: Result, form: FormData) { return act((db, v) => setExam(db, v, form)); }

export async function savePaper(_: Result, form: FormData) { return act((db, v) => study.savePaper(db, v, form)); }

export async function wantPaper(_: Result, form: FormData) { return act((db, v) => study.wantPaper(db, v, form)); }

export async function addPaper(_: Result, form: FormData): Promise<Result & { same?: boolean }> {
  const file = form.get("file"), stored = randomBytes(16).toString("hex") + ".pdf";
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  const r = await act((db, v) => study.addPaper(db, v, form, bytes, stored));
  if (r?.error) study.deleteStoredFile(stored);
  return { ...r, same: r?.error === study.SAME_PAPER };
}
