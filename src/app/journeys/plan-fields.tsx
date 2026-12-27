import Link from "next/link";
import { Area, AudiencePicker, Field, Switch } from "@/components/form";
import { addDays, todayIST } from "@/lib/format";
import type { Viewer } from "@/lib/permissions";
import { MAX_DAYS, PLAN_AUDIENCES, TRANSPORT, type PlanRow } from "@/lib/plans";

/** One answer out of a few, as chips. */
export function Chips({ label, name, options, value }: { label: string; name: string; options: Record<string, string>; value?: string }) {
  return (
    <fieldset><legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">{Object.entries(options).map(([id, text]) => (
        <label key={id} className="chip bg-wash"><input type="radio" name={name} value={id} defaultChecked={id === value} required className="sr-only" />{text}</label>
      ))}</div>
    </fieldset>
  );
}

const dates = () => ({ min: todayIST(), max: addDays(todayIST(), MAX_DAYS) });
/** Date, time and transport of a journey. */
export function JourneyBasics({ p, date }: { p?: PlanRow; date?: string }) {
  return (
    <>
      <div className="fields">
        <Field label="Date" name="on_date" type="date" {...dates()} defaultValue={p?.on_date ?? date} required />
        <Field label="Time (optional)" name="at_time" type="time" defaultValue={p?.at_time} />
      </div>
      <p className="hint -mt-3">Others see only a rough time, such as evening. People who are in see the exact time.</p>
      <Chips label="How do you travel?" name="transport" options={TRANSPORT} value={p?.transport ?? "train"} />
      <Field label="Train or bus, name or number (optional)" name="number" maxLength={60} defaultValue={p?.number} autoComplete="off" />
    </>
  );
}
/** Date, time, place and cost of an outing. */
export function OutingBasics({ p, date }: { p?: PlanRow; date?: string }) {
  return (
    <>
      <Field label="Where?" name="to_place" required minLength={2} maxLength={80} defaultValue={p?.to_place} autoComplete="off" />
      <div className="fields">
        <Field label="Date" name="on_date" type="date" {...dates()} defaultValue={p?.on_date ?? date} required />
        <Field label="Time (optional)" name="at_time" type="time" defaultValue={p?.at_time} />
      </div>
      <Field label="Cost for one person (optional)" name="cost" maxLength={60} defaultValue={p?.cost} autoComplete="off" ideas={["Free", "Under ₹200", "Everyone pays their own"]} />
    </>
  );
}
/** The rest, which most plans can do without. */
export function PlanExtras({ p }: { p?: PlanRow }) {
  return (
    <>
      <Field label="Where will you meet? (optional)" name="meet" maxLength={200} defaultValue={p?.meet} autoComplete="off" hint="Only people who are in can see this. Choose a public place." />
      <div className="fields"><Field stepper={1} label="How many more people? (optional)" name="places" type="number" inputMode="numeric" min={1} max={40} defaultValue={p?.places ?? undefined} hint="Leave it empty for no limit." /></div>
      <Area label="Note (optional)" name="about" maxLength={500} rows={3} defaultValue={p?.about} hint="Everyone who can see this plan can read it. Leave out phone numbers and seat numbers." />
    </>
  );
}
/** Who sees it and how they join. Chosen once, at the start. */
export function Sharing({ v, join }: { v: Viewer; join: "open" | "ask" }) {
  const { women } = v.user;
  return (
    <>
      <AudiencePicker options={PLAN_AUDIENCES} />
      <Chips label="How do people join?" name="join_by" options={{ ask: "They ask, I choose", open: "Anyone can join" }} value={join} />
      {women === "yes" ? (
        <Switch name="women_only" label="Women only" hint="Only women confirmed by the council can see it or join." />
      ) : women === "asked" ? <p className="hint">You asked for women-only plans. You can use them after the council confirms you.</p>
        : <details><summary className="link inline-flex min-h-11 items-center text-[.9375rem] text-soft">Want a women-only plan?</summary>
          <p className="hint">Only women confirmed by the student council can share, see and join these. <Link href="/me" className="link">Ask for it in Me</Link>, then come back here.</p></details>}
    </>
  );
}
