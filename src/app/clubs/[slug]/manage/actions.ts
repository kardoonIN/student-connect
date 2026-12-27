"use server";
import { act, type Result } from "@/lib/act";
import * as book from "@/lib/book";
import { addMember, endMembership, setPowers, setTitle, updateClub } from "@/lib/clubs";

export async function edit(_: Result, form: FormData) { return act((db, v) => updateClub(db, v, form)); }
export async function title(_: Result, form: FormData) { return act((db, v) => setTitle(db, v, form)); }
export async function powers(_: Result, form: FormData) { return act((db, v) => setPowers(db, v, Number(form.get("id")), form.getAll("can").map(String))); }
export async function add(_: Result, form: FormData) { return act((db, v) => addMember(db, v, Number(form.get("club")), Number(form.get("person")))); }
export async function end(_: Result, form: FormData) { return act((db, v) => endMembership(db, v, Number(form.get("id")))); }
export async function write(_: Result, form: FormData) { return act((db, v) => book.saveEntry(db, v, form)); }
export async function tear(_: Result, form: FormData) { return act((db, v) => book.removeEntry(db, v, form)); }
export async function tick(_: Result, form: FormData) { return act((db, v) => book.tick(db, v, form)); }
export async function begin(_: Result, form: FormData) { return act((db, v) => book.startBook(db, v, form)); }
