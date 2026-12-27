"use server";
import { act, type Result } from "@/lib/act";
import { addFlag } from "@/lib/flags";

export async function flag(_: Result, form: FormData) { return act((db, v) => addFlag(db, v, form)); }
