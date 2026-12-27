import { Thing } from "@/components/club";
import { Area, Field } from "@/components/form";
import { addDays, todayIST } from "@/lib/format";
import { MAX_DAYS, TEAM_KINDS, type TeamRow } from "@/lib/teams";
import { LOOK } from "./team-card";

/** Everything a team says about itself, for a new one and for changes. */
export function TeamFields({ t }: { t?: TeamRow }) {
  const today = todayIST();
  return (
    <>
      <fieldset>
        <legend className="label">What is it for?</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {TEAM_KINDS.map(k => (
            <label key={k} className="grid min-h-28 cursor-pointer place-items-center content-center gap-1.5 rounded-inner bg-wash p-2 text-[.9375rem] font-semibold transition-[scale,background-color,color] duration-300 ease-spring active:scale-95 has-checked:bg-marker has-checked:text-on-marker has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
              <input type="radio" name="kind" value={k} defaultChecked={k === t?.kind} required className="sr-only" /><Thing name={LOOK[k][0]} className="size-14 object-contain" />{k}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Title" name="title" required minLength={5} maxLength={80} defaultValue={t?.title} autoComplete="off" placeholder="Two people for a hackathon" />
      <Field label="Skills you need (optional)" name="skills" maxLength={200} defaultValue={t?.skills.join(", ")} autoComplete="off" hint="Up to 6, with commas between them." addIdeas ideas={["Coding", "Design", "Electronics", "Presenting", "Writing", "Video editing"]} />
      <Area label="What it is about and who you need" name="about" required minLength={20} maxLength={1000} rows={4} defaultValue={t?.about} hint="Leave out phone numbers. You can share them in the group chat." />
      <div className="fields">
        <Field stepper={1} label="People you need" name="places" type="number" inputMode="numeric" min={1} max={20} required defaultValue={t?.places} hint="Not counting you" />
        {/* The old date stays valid when only something else changes. */}
        <Field label="Last date to join" name="closes_on" type="date" min={t && t.closes_on < today ? t.closes_on : today} max={addDays(today, MAX_DAYS)} required defaultValue={t?.closes_on} hint={`Up to ${MAX_DAYS} days from now`} />
      </div>
    </>
  );
}
