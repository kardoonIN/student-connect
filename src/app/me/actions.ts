"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { endSession, requireViewer, sessionKey } from "@/lib/auth";
import { clearMoments } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { signOutDevice } from "@/lib/devices";
import { isLook } from "@/lib/look";
import { accountPapers, accountPhotos, askCorrection, deleteAccount, setWomenOnly, updateDetails, updateProfile } from "@/lib/people";
import { deletePhoto } from "@/lib/photos";
import { changePassword } from "@/lib/reset";
import { deleteStoredFile } from "@/lib/study";

export async function saveProfile(_: Result, form: FormData) { return act((db, v) => updateProfile(db, v, form)); }
export async function saveDetails(_: Result, form: FormData) { return act((db, v) => updateDetails(db, v, form)); }
export async function correct(_: Result, form: FormData) { return act((db, v) => askCorrection(db, v, form)); }
export async function womenOnly(_: Result, form: FormData) { return act((db, v) => setWomenOnly(db, v, form)); }

export async function setLook(form: FormData) {
  const look = form.get("look");
  if (isLook(look)) (await cookies()).set("look", look, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86400 });
}

export async function newPassword(_: Result, form: FormData) { const key = await sessionKey(); return act((db, v) => changePassword(db, v, form, key)); }

export async function signOutThere(_: Result, form: FormData) { const key = (await sessionKey()) ?? ""; return act((db, v) => signOutDevice(db, v, key, String(form.get("which")))); }

export async function deleteMe(_: Result, form: FormData): Promise<Result> {
  const { id } = (await requireViewer()).user, photos = accountPhotos(getDb(), id), papers = accountPapers(getDb(), id);
  const r = await act((db, v) => deleteAccount(db, v, form));
  if (!r?.ok) return r;
  // Files go only after the rows are gone for sure.
  [...photos, ...clearMoments(getDb())].forEach(deletePhoto);
  papers.forEach(deleteStoredFile);
  await endSession();
  redirect("/");
}
