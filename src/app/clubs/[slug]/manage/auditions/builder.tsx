"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { ActionForm, Field, Submit, Switch } from "@/components/form";
import { Icon } from "@/components/icons";
import type { Result } from "@/lib/act";
import { complete, LIMITS, QUESTION_BANK, QUESTION_TYPES, TEMPLATES, type Question, type QuestionType, type Round } from "@/lib/audition-kit";
import { ApplyForm, type FormClub } from "../../apply/apply-form";
import { save } from "./actions";

export type Setup = {
  id?: number; club: number; title: string; about: string; prepare: string; roles: string[]; form: Question[]; rounds: Round[]; criteria: string[]; years: number[];
  places: number | null; closes_on: string; results_on: string;
};
const STEPS = ["Basics", "Questions", "Rounds", "Check"] as const;
const fresh = (form: Question[]) => `q${1 + Math.max(0, ...form.map(q => Number(q.id.slice(1))))}`;
const clean = (list: string[]) => [...new Set(list.map(s => s.trim()).filter(Boolean))];

/**
 * Builds an audition in four small steps. Applicants' own screen stands beside it and changes with every letter.
 * `locked` means people have applied, so roles and questions stay as they were for everyone.
 */
export function Builder({ start, club, locked, live, today }: { start: Setup; club: FormClub; locked?: boolean; live?: boolean; today: string }) {
  const [s, setS] = useState(start), [step, setStep] = useState(0), [open, setOpen] = useState<string | null>(null), [look, setLook] = useState(0);
  const router = useRouter(), top = useRef<HTMLDivElement>(null);
  const set = (n: Partial<Setup>) => setS(o => ({ ...o, ...n }));
  const go = (n: number) => { setStep(n); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" })); };
  const setQ = (id: string, n: Partial<Question>) => set({ form: s.form.map(q => (q.id === id ? { ...q, ...n } : q)) });
  const add = (q: Question) => { set({ form: [...s.form, q] }); setOpen(q.id); };
  const move = <T,>(list: T[], i: number, by: number) => { const out = [...list], [x] = out.splice(i, 1); out.splice(i + by, 0, x); return out; };
  async function send(prev: Result, form: FormData): Promise<Result> {
    const r = await save(prev, form);
    if (r?.to) router.push(r.to);
    return r;
  }
  const roles = clean(s.roles), ready = { ...s, roles, criteria: clean(s.criteria), form: s.form.map(q => ({ ...q, options: clean(q.options) })) };
  const preview = <ApplyForm key={`${look}-${roles.join()}`} preview club={club} who="The student's name, year and branch" a={{ ...ready, id: 0, title: s.title || "Title of the audition", rounds: s.rounds.filter(r => r.name) }} />;

  return (
    <div ref={top} className="scroll-mt-4 md:scroll-mt-26 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10">
      <ActionForm action={send}>
        <input type="hidden" name="setup" value={JSON.stringify(ready)} />
        <nav aria-label="Steps" className="mb-7 grid grid-cols-4 gap-1 rounded-full bg-wash p-1">{STEPS.map((name, i) => (
          <button key={name} type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className="min-h-11 rounded-full px-1 text-[.9375rem] font-semibold transition-colors duration-200 aria-[current]:bg-marker aria-[current]:text-on-marker">{name}</button>))}</nav>

        {step === 0 && <div className="grid gap-6">
          <Text label="Title" value={s.title} set={title => set({ title })} max={100} />
          <Text label="What is it about?" value={s.about} set={about => set({ about })} max={1000} long hint="Two or three lines. Who are you looking for?" />
          <Text label="How should people prepare?" value={s.prepare} set={prepare => set({ prepare })} max={1000} long hint="Tell everyone the same thing early: how long, what to bring, what to wear. People who are new need this most." />
          <div className="fields">
            <Day label="Last date to apply" value={s.closes_on} set={closes_on => set({ closes_on })} min={live ? undefined : today} required />
            <Day label="Results by (optional)" value={s.results_on} set={results_on => set({ results_on })} min={s.closes_on} hint="People wait more calmly when they know the date." />
          </div>
          <fieldset disabled={locked}><legend className="label">Who can apply?</legend>
            <div className="flex flex-wrap gap-2">
              <label className="chip bg-paper"><input type="radio" name="_who" className="sr-only" checked={!s.years.length} onChange={() => set({ years: [] })} />All years</label>
              {["First", "Second", "Third", "Final"].map((y, i) => <label key={y} className="chip bg-paper"><input type="checkbox" className="sr-only" checked={s.years.includes(i + 1)} onChange={e => set({ years: e.target.checked ? [...s.years, i + 1].sort() : s.years.filter(x => x !== i + 1) })} />{y} year</label>)}
            </div>
          </fieldset>
          <div className="fields"><Field label="Places (optional)" type="number" inputMode="numeric" min={1} max={500} stepper={1} value={s.places ?? ""} onChange={e => set({ places: e.target.value ? Number(e.target.value) : null })} hint="Only your team sees this." /></div>
        </div>}

        {step === 1 && <div className="grid gap-9">
          {locked && <p className="rounded-inner bg-wash p-4">People have already applied, so the roles and questions stay the same for everyone.</p>}
          <fieldset disabled={locked}><legend className="mb-3"><h2>Roles</h2></legend>
            <Lines items={s.roles} set={roles => set({ roles })} max={LIMITS.roles} letters={60} what="role" />
          </fieldset>
          <fieldset disabled={locked}><legend className="mb-1"><h2>Questions</h2></legend>
            <p className="mb-4 text-soft">Name, year and branch come with every application. Five questions or fewer get the most answers.</p>
            <ol className="grid gap-2.5">{s.form.map((q, i) => (
              <li key={q.id} className="card">
                <button type="button" aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? null : q.id)} className="flex min-h-16 w-full items-center gap-3.5 px-4.5 py-3 text-left">
                  <span aria-hidden className="display grid size-8 shrink-0 place-items-center rounded-full bg-wash font-bold">{i + 1}</span>
                  <span className="min-w-0 flex-1"><b className="block font-semibold wrap-anywhere">{q.label || "New question"}</b><span className="hint">{QUESTION_TYPES[q.type]}{q.need ? "" : ", optional"}{q.roles.length ? `, only for ${q.roles.join(", ")}` : ""}</span></span>
                </button>
                {open === q.id && <div className="grid gap-5 px-4.5 pt-1 pb-4.5">
                  <Text label="Question" value={q.label} set={label => setQ(q.id, { label })} max={200} />
                  <fieldset><legend className="label">How do people answer?</legend><div className="flex flex-wrap gap-2">{(Object.entries(QUESTION_TYPES) as [QuestionType, string][]).map(([t, name]) => (
                    <label key={t} className="chip min-h-11 bg-wash px-4"><input type="radio" name={`_type-${q.id}`} className="sr-only" checked={q.type === t} onChange={() => setQ(q.id, { type: t, options: (t === "one" || t === "many") && !q.options.length ? ["", ""] : q.options })} />{name}</label>))}</div></fieldset>
                  {(q.type === "one" || q.type === "many") && <fieldset><legend className="label">Answers to choose from</legend><Lines items={q.options} set={options => setQ(q.id, { options })} max={LIMITS.options} letters={80} what="answer" /></fieldset>}
                  <Text label="Help under the question (optional)" value={q.help} set={help => setQ(q.id, { help })} max={200} />
                  {roles.length > 1 && <fieldset><legend className="label">Who gets this question?</legend><div className="flex flex-wrap gap-2">
                    <label className="chip bg-wash"><input type="radio" className="sr-only" name={`_for-${q.id}`} checked={!q.roles.length} onChange={() => setQ(q.id, { roles: [] })} />Everyone</label>
                    {roles.map(r => <label key={r} className="chip bg-wash"><input type="checkbox" className="sr-only" checked={q.roles.includes(r)} onChange={e => setQ(q.id, { roles: e.target.checked ? [...q.roles, r] : q.roles.filter(x => x !== r) })} />{r}</label>)}</div></fieldset>}
                  <Switch label="People have to answer this" checked={q.need} onChange={e => setQ(q.id, { need: e.target.checked })} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-line btn-small" disabled={!i} onClick={() => set({ form: move(s.form, i, -1) })}>Move up</button>
                    <button type="button" className="btn btn-line btn-small" disabled={i === s.form.length - 1} onClick={() => set({ form: move(s.form, i, 1) })}>Move down</button>
                    <button type="button" className="btn btn-danger btn-small" onClick={() => { set({ form: s.form.filter(x => x !== q) }); setOpen(null); }}>Remove</button>
                  </div>
                </div>}
              </li>))}</ol>
            {!locked && s.form.length < LIMITS.questions && <div className="mt-4">
              <button type="button" className="btn btn-line" onClick={() => add(complete({ label: "" }, fresh(s.form)))}>Write a question</button>
              <p className="label mt-5">Or add a ready one</p>
              <div className="flex flex-wrap gap-2">{QUESTION_BANK.filter(b => !s.form.some(q => q.label === b.label)).map(b => <button key={b.label} type="button" className="chip bg-paper text-left whitespace-normal" onClick={() => add(complete(b, fresh(s.form)))}>{b.label}</button>)}</div>
            </div>}
          </fieldset>
        </div>}

        {step === 2 && <div className="grid gap-9">
          <fieldset><legend className="mb-1"><h2>Rounds</h2></legend><p className="mb-4 text-soft">Everyone sees these before they apply. You invite people from one round to the next.</p>
            <ol className="grid gap-2.5">{s.rounds.map((r, i) => (
              <li key={i} className="card grid gap-4 p-4.5">
                <Text label={`Round ${i + 1}`} value={r.name} set={name => set({ rounds: s.rounds.map((x, n) => (n === i ? { ...x, name } : x)) })} max={40} />
                <Text label="What happens?" value={r.about} set={about => set({ rounds: s.rounds.map((x, n) => (n === i ? { ...x, about } : x)) })} max={200} long />
                {!locked && s.rounds.length > 1 && <button type="button" className="btn btn-danger btn-small justify-self-start" onClick={() => set({ rounds: s.rounds.filter((_, n) => n !== i) })}>Remove round {i + 1}</button>}
              </li>))}</ol>
            {s.rounds.length < LIMITS.rounds && <button type="button" className="btn btn-line mt-4" onClick={() => set({ rounds: [...s.rounds, { name: "", about: "" }] })}>Add a round</button>}
          </fieldset>
          <fieldset><legend className="mb-1"><h2>What you mark</h2></legend><p className="mb-4 text-soft">Everyone in your team marks the same points from 1 to 5. Agree on them now, and it stays fair. Applicants don&apos;t see marks.</p>
            <Lines items={s.criteria} set={criteria => set({ criteria })} max={LIMITS.criteria} letters={40} what="point" />
          </fieldset>
        </div>}

        {step === 3 && <div>
          <h2>{live ? "Check your changes" : "Try it like a student"}</h2>
          <p className="mt-2 text-soft">{live ? "Applicants see changes at once." : "Go through the form below. When you open it, your followers get an alert."}</p>
        </div>}

        <div className="mt-9 flex flex-wrap gap-2.5">
          {step < 3 && <button type="button" className="btn min-h-13 px-10" onClick={() => go(step + 1)}>Next</button>}
          {(step === 3 || live) && <Submit name="as" value="open" className={live && step < 3 ? "btn-line min-h-13" : "min-h-13 px-8"} confirm={live ? undefined : `Open this audition? Followers of ${club.name} get an alert.`}>{live ? "Save changes" : "Open the audition"}</Submit>}
          {!live && <Submit name="as" value="draft" className="btn-line min-h-13">Save draft</Submit>}
        </div>
      </ActionForm>

      <section aria-label="What applicants see" className={`mt-8 lg:sticky lg:top-26 lg:mt-0 lg:block lg:self-start ${step === 3 ? "" : "hidden"}`}>
        <div className="mb-3 flex items-center justify-between"><p className="font-semibold">What applicants see</p><button type="button" className="link min-h-11" onClick={() => setLook(look + 1)}>Start again</button></div>
        <div className="max-h-[calc(100dvh-12rem)] overflow-y-auto rounded-card ring-1 ring-line">{preview}</div>
      </section>
    </div>
  );
}

/** Pick a starting point. The one that fits the club comes first. */
export function Templates({ first, base, pick }: { first: string; base: string; pick: ReactNode }) {
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">{[...TEMPLATES].sort((a, b) => Number(b.id === first) - Number(a.id === first)).map(t => (
        <li key={t.id}><Link href={`${base}?from=${t.id}`} className="card flex min-h-full flex-col p-5 transition-[scale] duration-500 ease-spring active:scale-98">
          <span className="flex items-center justify-between gap-3"><b className="display text-xl font-bold tracking-tight">{t.name}</b>{t.id === first && <span className="tag tag-marker">Fits your club</span>}</span>
          <span className="mt-1.5 text-soft">{t.rounds.map(r => r.name).join(", then ")}</span>
        </Link></li>))}</ul>
      {pick}
    </>
  );
}

function Text({ label, value, set, max, hint, long }: { label: string; value: string; set: (v: string) => void; max: number; hint?: string; long?: boolean }) {
  const Box = long ? "textarea" : "input";
  return <label className="block"><span className="label">{label}</span><Box className={`input ${long ? "field-sizing-content min-h-24" : ""}`} value={value} maxLength={max} onChange={(e: { target: { value: string } }) => set(e.target.value)} />{hint && <span className="hint mt-1 block">{hint}</span>}</label>;
}
const Day = ({ set, ...field }: { label: string; value: string; set: (v: string) => void; min?: string; hint?: string; required?: boolean }) => <Field {...field} type="date" onChange={e => set(e.target.value)} />;
/** A short list that people edit line by line. */
function Lines({ items, set, max, letters, what }: { items: string[]; set: (v: string[]) => void; max: number; letters: number; what: string }) {
  const box = useRef<HTMLDivElement>(null);
  const add = () => { set([...items, ""]); requestAnimationFrame(() => [...(box.current?.querySelectorAll("input") ?? [])].at(-1)?.focus()); };
  return (
    <div ref={box} className="grid gap-2">
      {items.map((x, i) => (
        <div key={i} className="relative"><input aria-label={`${what} ${i + 1}`} className="input pr-13" value={x} maxLength={letters} onChange={e => set(items.map((y, n) => (n === i ? e.target.value : y)))} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (items.length < max) add(); } }} />
          <button type="button" aria-label={`Remove ${x || what}`} className="absolute top-1 right-1 grid size-11 place-items-center rounded-full" onClick={() => set(items.filter((_, n) => n !== i))}><Icon name="close" /></button></div>))}
      {items.length < max && <button type="button" className="link min-h-11 justify-self-start" onClick={add}>Add {/^[aeiou]/.test(what) ? "an" : "a"} {what}</button>}
    </div>
  );
}
