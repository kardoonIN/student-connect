"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, Submit, Switch } from "@/components/form";
import { SCORES } from "@/lib/audition-kit";
import type { Mark } from "@/lib/auditions";
import { marks } from "../../actions";

/** One panel member's marks. Saving can go straight to the next person, so a long list stays quick. */
export function Marks({ id, criteria, mine, next }: { id: number; criteria: string[]; mine: Mark | null; next?: string }) {
  const [aside, setAside] = useState(!!mine?.aside), [scores, setScores] = useState<Record<string, number>>(mine?.scores ?? {}), router = useRouter();
  return (
    <ActionForm className="grid gap-6" action={async (prev, form) => { const r = await marks(prev, form); if (r?.ok && form.get("then") && next) router.push(next); return r; }}>
      <input type="hidden" name="id" value={id} />
      {!aside && criteria.map((c, i) => (
        <fieldset key={c}><legend className="mb-2 flex w-full justify-between gap-3"><b className="font-semibold">{c}</b><span className="text-soft">{SCORES[scores[c] - 1]}</span></legend>
          <div className="grid grid-cols-5 gap-1.5">{SCORES.map((word, n) => (
            <label key={word} className="chip min-h-12 bg-wash px-0 text-lg tabular-nums"><input type="radio" name={`s${i}`} value={n + 1} checked={scores[c] === n + 1} onChange={() => setScores({ ...scores, [c]: n + 1 })} className="sr-only" aria-label={`${n + 1}, ${word}`} />{n + 1}</label>))}</div>
        </fieldset>))}
      <label className="block"><span className="label">Note for your team (optional)</span><textarea name="note" defaultValue={mine?.note} maxLength={1000} className="input min-h-24" /><span className="hint mt-1 block">Write what you saw, not what you guess. The applicant can&apos;t read it here.</span></label>
      <Switch name="aside" label="I know this person well" hint="Step aside and let others mark. It keeps the audition fair." checked={aside} onChange={e => setAside(e.target.checked)} />
      <div className="flex flex-wrap gap-2.5">{next && <Submit name="then" value="next">Save and next</Submit>}<Submit className={next ? "btn-line" : ""}>Save</Submit></div>
    </ActionForm>
  );
}
