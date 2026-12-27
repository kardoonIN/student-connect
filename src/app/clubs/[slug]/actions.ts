"use server";
import { PHOTO_TYPES } from "@/app/updates/photo-types";
import { act, UserError, type Result } from "@/lib/act";
import { askedOf } from "@/lib/audition-kit";
import { applyToAudition, auditionPhotosOf, bookSlot, checkApply, formOf, withdrawApplication } from "@/lib/auditions";
import { requireViewer } from "@/lib/auth";
import { leaveClub, setFollow } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { deletePhoto, savePhoto } from "@/lib/photos";

export async function follow(_: Result, form: FormData) { return act((db, v) => setFollow(db, v, form)); }
export async function leave(_: Result, form: FormData) { return act((db, v) => leaveClub(db, v, Number(form.get("club")))); }
export async function book(_: Result, form: FormData) { return act((db, v) => bookSlot(db, v, Number(form.get("id")), Number(form.get("slot"))), true); }

export async function apply(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), db = getDb(), before = auditionPhotosOf(db, v.user.id), photos: Record<string, string> = {};
  try {
    // Permission comes first, so nobody else can make the server open and store pictures.
    const { a } = checkApply(db, v, Number(form.get("audition")));
    for (const q of askedOf(formOf(a), String(form.get("role")), String(form.get("role2") ?? "")).filter(q => q.type === "photo")) {
      const file = form.get(q.id);
      if (!(file instanceof File) || !file.size) continue;
      if (!PHOTO_TYPES.includes(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
      photos[q.id] = (await savePhoto(file)).name;
    }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  const r = await act((db, v) => applyToAudition(db, v, form, photos), true);
  tidy(r?.error ? Object.values(photos) : before, r?.error ? [] : auditionPhotosOf(db, v.user.id));
  return r;
}
export async function withdraw(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), db = getDb(), before = auditionPhotosOf(db, v.user.id);
  const r = await act((db, v) => withdrawApplication(db, v, Number(form.get("id"))));
  tidy(before, auditionPhotosOf(db, v.user.id));
  return r;
}
/** Deletes picture files that no application uses any more. */
const tidy = (had: string[], uses: string[]) => { for (const f of had) if (!uses.includes(f)) deletePhoto(f); };
