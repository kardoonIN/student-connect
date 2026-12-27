"use server";
import { act, type Result } from "@/lib/act";
import * as h from "@/lib/hostel";

export async function ask(_: Result, form: FormData) { return act((db, v) => h.askToStay(db, v, form)); }
export async function leave() { return act((db, v) => h.leaveHostel(db, v)); }
export async function rate(_: Result, form: FormData) { return act((db, v) => h.rateMeal(db, v, form)); }
export async function report(_: Result, form: FormData) { return act((db, v) => h.reportIssue(db, v, form)); }
export async function same(_: Result, form: FormData) { return act((db, v) => h.sameIssue(db, v, form)); }
export async function removeIssue(_: Result, form: FormData) { return act((db, v) => h.removeIssue(db, v, form)); }
export async function answer(_: Result, form: FormData) { return act((db, v) => h.answerIssue(db, v, form)); }
export async function decide(_: Result, form: FormData) { return act((db, v) => h.decideStay(db, v, form)); }
export async function remove(_: Result, form: FormData) { return act((db, v) => h.removeResident(db, v, form)); }
export async function facts(_: Result, form: FormData) { return act((db, v) => h.saveFacts(db, v, form)); }
export async function menu(_: Result, form: FormData) { return act((db, v) => h.saveMenu(db, v, form)); }
