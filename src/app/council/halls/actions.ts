"use server";
import { act, type Result } from "@/lib/act";
import { retireHall, saveHall } from "@/lib/halls";

export async function save(_: Result, form: FormData) { return act((db, v) => saveHall(db, v, form)); }
export async function retire(_: Result, form: FormData) { return act((db, v) => retireHall(db, v, Number(form.get("id")))); }
