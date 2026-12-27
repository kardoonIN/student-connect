import { ActionForm, Choice, Field, Submit } from "@/components/form";
import { SPORTS } from "@/college/campus";
import { addDays, isPlaceholder, todayIST } from "@/lib/format";
import type { MatchRow } from "@/lib/sports";
import { add, edit } from "./actions";

/** Adds a match, or changes the details of `m`. */
export function MatchForm({ m, fests, fest }: { m?: MatchRow; fests: { slug: string; name: string }[]; fest?: string }) {
  return (
    <ActionForm action={m ? edit : add} draft={m ? undefined : "match"} className="grid gap-6">
      {m && <input type="hidden" name="id" value={m.id} />}
      <Choice label="Game" name="sport" required defaultValue={m?.sport ?? ""}><option value="" disabled>Choose the game</option>{SPORTS.map(s => <option key={s}>{s}</option>)}</Choice>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="First side" name="side_a" required maxLength={30} defaultValue={m?.side_a} hint="A hostel, a branch, a year or a team." /><Field label="Second side" name="side_b" required maxLength={30} defaultValue={m?.side_b} /></div>
      <div className="fields"><Field label="Date" name="day" type="date" required min={addDays(todayIST(), -7)} defaultValue={m?.starts_at.slice(0, 10) ?? todayIST()} /><Field label="Starts" name="at" type="time" required defaultValue={m?.starts_at.slice(11)} /></div>
      <Field label="Ground (optional)" name="venue" maxLength={60} defaultValue={m && !isPlaceholder(m.venue) ? m.venue : ""} />
      <Field label="Stage (optional)" name="stage" maxLength={40} defaultValue={m?.stage} ideas={["Group match", "Quarter-final", "Semi-final", "Final"]} />
      <Choice label="Part of a fest?" name="fest" defaultValue={m?.fest_slug ?? fest ?? ""}><option value="">No</option>{fests.map(f => <option key={f.slug} value={f.slug}>{f.name}</option>)}</Choice>
      {m && <input type="hidden" name="title" value={m.title} />}
      <Submit className="sm:justify-self-start">{m ? "Save details" : "Add match"}</Submit>
    </ActionForm>
  );
}
