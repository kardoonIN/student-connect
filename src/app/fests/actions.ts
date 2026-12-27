"use server";
import { act, type Result } from "@/lib/act";
import { setAlert } from "@/lib/fest-day";
import * as f from "@/lib/fests";
import { openFestPasses, takeFestPass } from "@/lib/passes";

export async function offer(_: Result, form: FormData) { return act((db, v) => f.offerHelp(db, v, form), true); }
export async function takeBack(_: Result, form: FormData) { return act((db, v) => f.takeBackHelp(db, v, form)); }
export async function answer(_: Result, form: FormData) { return act((db, v) => f.answerHelp(db, v, form)); }
export async function edit(_: Result, form: FormData) { return act((db, v) => f.editFest(db, v, form)); }
export async function message(_: Result, form: FormData) { return act((db, v) => setAlert(db, v, form)); }
export async function takePass(_: Result, form: FormData) { return act((db, v) => takeFestPass(db, v, form), true); }
export async function openPasses(_: Result, form: FormData) { return act((db, v) => openFestPasses(db, v, form)); }
