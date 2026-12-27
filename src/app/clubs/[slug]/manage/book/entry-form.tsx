"use client";
import { useState } from "react";
import { ActionForm, Area, Choice, Field, Submit } from "@/components/form";
import type { Entry, Kind } from "@/lib/book";
import { write } from "../actions";

const KINDS: [Kind, string, string][] = [["plan", "A job in the year", "Open auditions"], ["know", "Good to know", "How to book the hall"], ["ask", "Who to ask", "Permission for the hall"]];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Adds something to the book, or changes it. Only a job in the year needs a month. */
export function EntryForm({ club, e, month }: { club: number; e?: Entry; month?: number }) {
  const [kind, setKind] = useState<Kind>(e?.kind ?? "know");
  return (
    <ActionForm action={write} reset={!e} draft={e ? undefined : `book-${club}`} className="grid gap-5">
      <input type="hidden" name="club" value={club} />{e && <input type="hidden" name="id" value={e.id} />}
      <fieldset><legend className="label">What is it?</legend><div className="flex flex-wrap gap-2">{KINDS.map(([id, text]) => <label key={id} className="chip bg-wash"><input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id)} className="sr-only" />{text}</label>)}</div></fieldset>
      {kind === "plan" && <Choice label="Month" name="month" defaultValue={e?.month ?? month}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Choice>}
      <Field label="Title" name="title" defaultValue={e?.title} required maxLength={90} placeholder={KINDS.find(k => k[0] === kind)![2]} />
      <Area label="Details (optional)" name="body" defaultValue={e?.body} rows={4} maxLength={1500} hint={kind === "ask" ? "Write the post or the office. No phone numbers." : "Write it for someone who has never done this."} />
      <Submit className="sm:justify-self-start">{e ? "Save" : "Add"}</Submit>
    </ActionForm>
  );
}
