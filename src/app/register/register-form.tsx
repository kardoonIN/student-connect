"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BranchOptions } from "@/components/branches";
import { ActionForm, Area, Choice, Field, Submit, Switch } from "@/components/form";
import { CampusPass } from "@/components/pass";
import type { Result } from "@/lib/act";
import { COLLEGE_MAIL, mailProblem, PHONE_HELP, phoneOf } from "@/lib/contact";
import { whoLine } from "@/lib/format";
import { BRANCHES, yearsOf } from "@/lib/options";
import { register } from "../signin/actions";

const WHO = [["1", "First year"], ["2", "Second year"], ["3", "Third year"], ["4", "Final year"], ["alumni", "Alumni"]];
const STEPS = ["Who you are", "How to reach you", "Your password"];

/** Three short steps beside a campus pass that fills in as the person types. The fourth step, the code, has its own page. */
export function RegisterForm() {
  const [step, setStep] = useState(0), [who, setWho] = useState(""), [branch, setBranch] = useState(""), [name, setName] = useState(""), [out, setOut] = useState("");
  const top = useRef<HTMLHeadingElement>(null), moved = useRef(false), alumni = who === "alumni";
  useEffect(() => { if (moved.current) { top.current?.focus(); top.current?.scrollIntoView({ block: "center" }); } }, [step]);
  const go = (to: number) => { moved.current = true; setStep(to); };
  /** Drops a branch that this year cannot have, such as MBA for a third year. */
  const pick = (value: string) => { setWho(value); if (value !== "alumni" && (!BRANCHES.includes(branch) || +value > yearsOf(branch))) setBranch(""); };
  const line = who ? whoLine({ kind: alumni ? "alumni" : "student", year: +who || null, branch, passout_year: +out || null }).replace(/, $/, "") : "Your year and branch";

  async function next(prev: Result, form: FormData): Promise<Result> {
    if (step === 1) {
      const error = mailProblem(String(form.get("email")), alumni) || (phoneOf(String(form.get("phone")), alumni) ? "" : PHONE_HELP);
      if (error) return { error };
    }
    if (step < 2) { go(step + 1); return null; }
    const r = await register(prev, form);
    if (r?.error && /email|mail|number|address/i.test(r.error)) go(1);
    return r;
  }
  // Steps ahead are switched off, so the browser does not ask for answers the person has not reached yet.
  const part = (i: number, children: ReactNode) => <fieldset hidden={step !== i} disabled={step < i} className="grid gap-6"><legend className="sr-only">{STEPS[i]}</legend>{children}</fieldset>;

  return (
    <div className="grid grid-cols-1 gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className={`mx-auto w-60 lg:sticky lg:top-28 lg:order-last lg:block lg:w-full lg:self-start ${step === 2 ? "" : "hidden"}`}><CampusPass name={name.trim() || "Your name"} line={line} status={`Step ${step + 1} of 4`} clubs={[]} /></div>
      <ActionForm action={next} className="md:max-w-2xl">
        <div aria-hidden className="mb-5 grid grid-cols-4 gap-1.5">{[0, 1, 2, 3].map(i => <span key={i} className={`h-1.5 rounded-full transition-colors duration-500 ${i <= step ? "bg-ink" : "bg-wash"}`} />)}</div>
        <h2 ref={top} tabIndex={-1} className="mb-6 outline-none">{STEPS[step]}<span className="sr-only">, step {step + 1} of 4</span></h2>
        {part(0, <>
          <fieldset>
            <legend className="label">I am in</legend>
            <div className="flex flex-wrap gap-2">
              {WHO.map(([value, label]) => (
                <label key={value} className="chip bg-wash"><input type="radio" name="who" value={value} required className="sr-only" onChange={() => pick(value)} />{label}</label>
              ))}
            </div>
          </fieldset>
          {alumni && <Field label="Year you passed out" name="passout_year" inputMode="numeric" pattern="\d{4}" title="Four numbers, for example 2022" placeholder="2022" required onChange={e => setOut(e.target.value)} />}
          <Choice label="Branch" name="branch" value={branch} required onChange={e => setBranch(e.target.value)}>
            <option value="" disabled>Choose your branch</option>
            <BranchOptions year={+who || undefined} alumni={alumni} />
          </Choice>
          <Field label="Full name" name="name" autoComplete="name" required minLength={2} maxLength={80} onChange={e => setName(e.target.value)} hint="As on your college ID." />
        </>)}
        {part(1, <>
          <Field label={alumni ? "Email" : "College mail"} name="email" type="email" autoComplete="email" required placeholder={alumni ? undefined : `name${COLLEGE_MAIL}`}
            hint={alumni ? "We send a code here." : `It must end in ${COLLEGE_MAIL}. We send a code here.`} />
          <Field label="Mobile number" name="phone" type="tel" autoComplete="tel" required placeholder="98765 43210" hint={alumni ? "From another country? Start with + and the country code." : "10 digits."} />
          {alumni && <Area label="How can the council know that you studied here?" name="proof" required minLength={10} maxLength={300} rows={3} hint="One sentence is enough. For example: a teacher who taught you, or a club you were in." />}
          <p className="rounded-inner bg-wash px-4 py-3 text-[.9375rem]">Only the student council sees your email and number, to check that you are from the college. No one else ever does.</p>
        </>)}
        {part(2, <>
          <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." />
          <Switch name="listed" label="Let students find me by name" hint="Confirmed students and alumni can then find you. You choose what they see, and can change this in Me." />
          <label className="flex gap-3"><input type="checkbox" name="rules" required className="mt-1 size-5 shrink-0" /><span><b>I accept the rules of use</b><span className="hint block">One real account, no ragging or harassment. <Link href="/terms" target="_blank" className="link">Read the rules</Link></span></span></label>
        </>)}
        <div className="mt-7 flex gap-3">
          {step > 0 && <button type="button" className="btn btn-line min-h-14" onClick={() => go(step - 1)}>Back</button>}
          <Submit className="min-h-14 flex-1 text-lg">{step < 2 ? "Continue" : "Create account"}</Submit>
        </div>
      </ActionForm>
    </div>
  );
}
