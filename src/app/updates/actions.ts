"use server";
import { redirect } from "next/navigation";
import { act, UserError, type Result } from "@/lib/act";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deletePhoto, savePhoto } from "@/lib/photos";
import { checkPost, createPost, removePost, toggleLike } from "@/lib/posts";
import { PHOTO_TYPES } from "./photo-types";

export async function postUpdate(_: Result, form: FormData): Promise<Result> {
  const v = await requireViewer(), file = form.get("photo");
  let photo: Awaited<ReturnType<typeof savePhoto>> | null = null;
  try {
    // Permission comes first, so nobody else can make the server open and store pictures.
    const has = file instanceof File && file.size > 0;
    checkPost(getDb(), v, form, has);
    if (has) {
      if (!PHOTO_TYPES.includes(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
      photo = await savePhoto(file);
    }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  const r = await act((db, v) => createPost(db, v, form, photo), true);
  if (r?.error && photo) deletePhoto(photo.name);
  return r;
}

export async function like(postId: number, on: boolean) { return act((db, v) => toggleLike(db, v, Number(postId), on === true)); }

export async function remove(_: Result, form: FormData): Promise<Result> {
  let photo = null as string | null;
  const r = await act((db, v) => { photo = removePost(db, v, Number(form.get("id"))); return "Update removed."; });
  if (r?.error) return r;
  if (photo) deletePhoto(photo);
  // Its own page is gone now, so the person goes back to the club.
  if (form.get("club")) redirect(`/clubs/${encodeURIComponent(String(form.get("club")))}`);
  return r;
}
