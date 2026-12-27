"use client";
import { useRef, useState } from "react";
import { Summary } from "@/components/fold";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { fill } from "@/lib/fill";
import { DAYS, MEAL_IDS, MEALS, type Meal, type Times } from "@/lib/mess";
import { menu } from "../actions";

/** The whole week in one form. All seven days stay on the page, so nothing typed is lost when the day changes. */
export function WeekForm({ id, week, times, note, today }: { id: number; week: Partial<Record<Meal, string>>[]; times: Times; note: string; today: number }) {
  const [day, setDay] = useState(today), box = useRef<HTMLDivElement>(null);
  const cell = (d: number, m: Meal) => box.current!.querySelector<HTMLTextAreaElement>(`[name="${d}-${m}"]`)!;
  return (
    <ActionForm action={menu} className="grid gap-6">
      <input type="hidden" name="id" value={id} />
      <div className="card p-4 md:p-6">
        <div role="group" aria-label="Day" className="grid grid-cols-7 gap-1 rounded-full bg-wash p-1">{DAYS.map((d, i) => (
          <button key={d} type="button" aria-pressed={i === day} aria-label={d} onClick={() => setDay(i)} className="grid min-h-11 place-items-center rounded-full text-[.9375rem] font-semibold transition-colors aria-pressed:bg-marker aria-pressed:text-on-marker">{d.slice(0, 2)}</button>
        ))}</div>
        <div ref={box}>{DAYS.map((d, i) => (
          <fieldset key={d} hidden={i !== day} className="mt-5">
            <legend className="float-left mb-4 w-full text-[1.375rem] font-bold tracking-tight">{d}{i === today && ", today"}</legend>
            <div className="clear-both grid gap-4 sm:grid-cols-2">{MEAL_IDS.map(m => <Area key={m} label={MEALS[m]} name={`${i}-${m}`} rows={2} maxLength={200} defaultValue={week[i][m] ?? ""} placeholder="Dish, dish, dish" />)}</div>
          </fieldset>
        ))}</div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><span id="copy" className="font-semibold">Copy from</span>
          <select aria-labelledby="copy" className="input min-h-11 w-auto rounded-full py-1.5" value="" onChange={e => { const from = Number(e.target.value); for (const m of MEAL_IDS) fill(cell(day, m), cell(from, m).value); }}>
            <option value="" disabled>another day</option>{DAYS.map((d, i) => i !== day && <option key={d} value={i}>{d}</option>)}
          </select></div>
      </div>
      <details className="card p-5"><Summary>Mess timings and note</Summary>
        <div className="mt-4 grid gap-4">
          {MEAL_IDS.map(m => <fieldset key={m} className="grid grid-cols-2 gap-3"><legend className="mb-1 font-semibold">{MEALS[m]}</legend>
            <Field label="From" name={`${m}-from`} type="time" defaultValue={times[m]?.[0]} /><Field label="Till" name={`${m}-to`} type="time" defaultValue={times[m]?.[1]} /></fieldset>)}
          <Field label="Note under the menu (optional)" name="mess_note" maxLength={300} defaultValue={note} ideas={["Special dinner on Sunday", "The mess is closed on Sunday night"]} />
        </div></details>
      <div><Submit className="w-full sm:w-auto">Save the week</Submit><p className="hint mt-2">Put a comma between dishes. Leave a meal empty if it is not served.</p></div>
    </ActionForm>
  );
}
