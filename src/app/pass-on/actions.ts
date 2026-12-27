"use server";
import { redirect } from "next/navigation";
import { PHOTO_TYPES } from "@/app/updates/photo-types";
import { act, UserError, type Result } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkListing, createListing, endListing } from "@/lib/listings";
import { deletePhoto, savePhoto } from "@/lib/photos";

export async function post(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), file = form.get("photo");
  let photo: Awaited<ReturnType<typeof savePhoto>> | null = null, id = 0;
  try {
    // Permission comes first, so nobody else can make the server open and store pictures.
    const has = file instanceof File && file.size > 0;
    checkListing(getDb(), v, form, has);
    if (has) {
      if (!PHOTO_TYPES.includes(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
      photo = await savePhoto(file);
    }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  const r = await act((db, v) => { id = createListing(db, v, form, photo); });
  if (r?.error) { if (photo) deletePhoto(photo.name); return r; }
  redirect(`/pass-on/${id}`);
}
export async function end(_: Result, form: FormData): Promise<Result> {
  let photo = null as string | null;
  const r = await act((db, v) => { photo = endListing(db, v, form); });
  if (r?.error) return r;
  if (photo) deletePhoto(photo);
  redirect("/pass-on");
}
