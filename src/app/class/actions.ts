"use server";
import { act, type Result } from "@/lib/act";
import { removeClassItem, saveClassItem } from "@/lib/class";

export async function save(_: Result, form: FormData) { return act((db, v) => saveClassItem(db, v, form)); }
export async function remove(_: Result, form: FormData) { return act((db, v) => removeClassItem(db, v, form)); }
