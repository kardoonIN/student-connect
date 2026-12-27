"use server";
import { act, type Result } from "@/lib/act";
import { blockPerson, requestTalk, unblockPerson } from "@/lib/people";

export async function askToTalk(_: Result, form: FormData) { return act((db, v) => requestTalk(db, v, form)); }
export async function block(_: Result, form: FormData) { return act((db, v) => blockPerson(db, v, form)); }
export async function unblock(_: Result, form: FormData) { return act((db, v) => unblockPerson(db, v, form)); }
