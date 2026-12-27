"use server";
import { act, UserError, type Result } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { addMoment, addToCircle, checkMoment, endMoment, removeFromCircle } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { deletePhoto, savePhoto } from "@/lib/photos";
import { PHOTO_TYPES } from "../updates/photo-types";

export async function add(_: Result, form: FormData): Promise<Result> { return act((db, v) => addToCircle(db, v, form)); }
export async function remove(_: Result, form: FormData): Promise<Result> { return act((db, v) => removeFromCircle(db, v, form)); }

export async function share(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), file = form.get("photo");
  let photo: Awaited<ReturnType<typeof savePhoto>> | null = null;
  try {
    // Permission comes first, so nobody else can make the server open and store pictures.
    const has = file instanceof File && file.size > 0;
    checkMoment(getDb(), v, form, has);
    if (has) {
      if (!PHOTO_TYPES.includes(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
      photo = await savePhoto(file);
    }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  const r = await act((db, v) => addMoment(db, v, form, photo));
  if (r?.error && photo) deletePhoto(photo.name);
  return r;
}
export async function end(_: Result, form: FormData): Promise<Result> { return act((db, v) => endMoment(db, v, Number(form.get("id")))); }
