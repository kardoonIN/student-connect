"use server";
import { redirect } from "next/navigation";
import { act, allow, type Result } from "@/lib/act";
import { channelFor, deleteMessage, reportMessage } from "@/lib/chat";
import { muteChat } from "@/lib/alerts";
import { answerTalk } from "@/lib/people";

export async function report(_: Result, form: FormData) { return act((db, v) => reportMessage(db, v, form)); }
export async function removeOwn(_: Result, form: FormData) { return act((db, v) => deleteMessage(db, v, form)); }

export async function mute(_: Result, form: FormData) { return act((db, v) => {
  const c = channelFor(db, v, String(form.get("slug")));
  allow(!!c, "You can't open this chat.");
  return muteChat(db, v, c.id, form.get("on") === "1");
}); }

export async function answer(_: Result, form: FormData): Promise<Result> {
  const r = await act((db, v) => answerTalk(db, v, form));
  if (r?.ok && form.get("answer") === "accept") redirect(`/chat/${form.get("slug")}`);
  return r;
}
