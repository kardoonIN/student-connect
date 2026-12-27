"use server";
import { redirect } from "next/navigation";
import { act, type Result } from "@/lib/act";
import { answerAsk, askToJoin, createTeam, leaveTeam, needPlayersToday, removeFromTeam, setTeamOpen, updateTeam } from "@/lib/teams";

async function create(make: typeof createTeam, form: FormData): Promise<Result> {
  let id = 0;
  const r = await act((db, v) => { id = make(db, v, form); });
  if (r?.error) return r;
  redirect(`/team-up/${id}`);
}
export async function start(_: Result, form: FormData) { return create(createTeam, form); }
export async function needPlayers(_: Result, form: FormData) { return create(needPlayersToday, form); }
export async function save(_: Result, form: FormData) { return act((db, v) => updateTeam(db, v, form)); }
export async function ask(_: Result, form: FormData) { return act((db, v) => askToJoin(db, v, form)); }
export async function leave(_: Result, form: FormData) { return act((db, v) => leaveTeam(db, v, form)); }
export async function answer(_: Result, form: FormData) { return act((db, v) => answerAsk(db, v, form), form.get("answer") === "accept"); }
export async function remove(_: Result, form: FormData) { return act((db, v) => removeFromTeam(db, v, form)); }
export async function setOpen(_: Result, form: FormData) { return act((db, v) => setTeamOpen(db, v, form)); }
