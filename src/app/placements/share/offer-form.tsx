"use client";
import { useState } from "react";
import { ActionForm, Area, Choice, Field, Submit } from "@/components/form";
import { save } from "../actions";

type Kind = "job" | "intern";
export type Start = { id?: number; kind: Kind; company: string; role: string; year: number; pay: string; way: string; rounds: string; tips: string };

export function OfferForm({ start, ways, thisYear }: { start: Start; ways: [string, string][]; thisYear: number }) {
  const [kind, setKind] = useState(start.kind);
  return (
    <ActionForm action={save} draft={start.id ? undefined : "placement"} className="grid gap-6">
      {start.id && <input type="hidden" name="id" value={start.id} />}
      <fieldset><legend className="label">What did you get?</legend>
        <div className="grid grid-cols-2 gap-2">{([["job", "A job"], ["intern", "An internship"]] as const).map(([k, name]) => (
          <label key={k} className="chip min-h-13 bg-wash"><input type="radio" name="kind" value={k} checked={k === kind} onChange={() => setKind(k)} className="sr-only" />{name}</label>
        ))}</div>
      </fieldset>
      <Field label="Company" name="company" required minLength={2} maxLength={80} autoComplete="off" defaultValue={start.company} />
      <Field label="Your role" name="role" required minLength={2} maxLength={80} autoComplete="off" defaultValue={start.role} ideas={start.id ? undefined : ["Software engineer", "Graduate engineer trainee", "Analyst"]} />
      <Choice label="How did you get it?" name="way" required defaultValue={start.way}>{ways.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</Choice>
      <Choice label="Year of the offer" name="year" required defaultValue={start.year}>{Array.from({ length: thisYear - 1989 }, (_, i) => <option key={i}>{thisYear - i}</option>)}</Choice>
      {/* The key empties the box when the unit changes, so 12 lakh never becomes 12 rupees. */}
      {kind === "job" ? <Field key="job" label="Package in lakh a year (optional)" name="pay" inputMode="decimal" maxLength={6} autoComplete="off" defaultValue={start.kind === "job" ? start.pay : ""} hint="For example 6.5. Leave it empty if you don't want to say, or if the company asked you not to." />
        : <Field key="intern" label="Stipend in rupees a month (optional)" name="pay" inputMode="numeric" maxLength={7} autoComplete="off" defaultValue={start.kind === "intern" ? start.pay : ""} hint="For example 25000. Leave it empty if you don't want to say." />}
      <Area label="How did they select you? (optional)" name="rounds" maxLength={800} rows={4} defaultValue={start.rounds} hint="The rounds in order. Don't share exact test questions if you agreed to keep them private." />
      <Area label="What should a junior do to get ready? (optional)" name="tips" maxLength={800} rows={4} defaultValue={start.tips} />
      <Submit className="min-h-14 text-lg">{start.id ? "Save changes" : "Share it"}</Submit>
    </ActionForm>
  );
}
