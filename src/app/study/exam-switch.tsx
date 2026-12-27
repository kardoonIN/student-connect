import { ActionForm, Submit } from "@/components/form";
import { EXAM_DAYS } from "@/lib/exam";
import { shortDate } from "@/lib/format";
import { exam } from "./actions";

/** Turns exam mode on, until the last test of the class or for some weeks, or off. */
export function ExamSwitch({ on, last }: { on: string; last: string | null }) {
  if (on) return (
    <ActionForm action={exam} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p>Exam mode is on until <b>{shortDate(on)}</b>.</p><Submit name="set" value="off" className="btn-line btn-small">Turn off</Submit>
    </ActionForm>
  );
  return (
    <ActionForm action={exam} className="grid gap-4">
      <p>Home then shows only your test dates, papers and class chat. It ends by itself.</p>
      <fieldset><legend className="label">How long?</legend><div className="flex flex-wrap gap-2">
        {last && <label className="chip bg-wash"><input type="radio" name="days" value="" defaultChecked className="sr-only" />Until the last test, {shortDate(last)}</label>}
        {EXAM_DAYS.map((d, i) => <label key={d} className="chip bg-wash"><input type="radio" name="days" value={d} defaultChecked={!last && i === 0} className="sr-only" />{d / 7} {d === 7 ? "week" : "weeks"}</label>)}
      </div></fieldset>
      <Submit name="set" value="on" className="sm:justify-self-start">Turn on exam mode</Submit>
    </ActionForm>
  );
}
