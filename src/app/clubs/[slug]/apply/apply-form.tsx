"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { PHOTO_TYPES } from "@/app/updates/photo-types";
import { ActionForm, Submit } from "@/components/form";
import type { Result } from "@/lib/act";
import { askedOf, LIMITS, type Answers, type Question, type Round } from "@/lib/audition-kit";
import { longDate } from "@/lib/format";
import { palette, sculpture, studio } from "@/lib/posters";
import { apply } from "../actions";

export type FormAudition = { id: number; title: string; about: string; prepare: string; roles: string[]; form: Question[]; rounds: Round[]; closes_on: string; results_on: string };
export type FormClub = { name: string; slug: string; palette: string; texture: string };
type State = { role: string; role2: string; answers: Answers };

const MAX_PHOTO = 8 * 1024 * 1024;
const text = (v?: string | string[]) => (Array.isArray(v) ? v.join(", ") : v ?? "");
/** What is still wrong with an answer, in words. Empty when it is fine. The server checks everything again. */
function problem(q: Question, v: string | string[] | undefined, photo: boolean): string {
  const t = text(v).trim();
  if (q.type === "photo") return q.need && !photo && !t ? "Choose a photo to go on." : "";
  if (!t) return !q.need ? "" : q.type === "one" || q.type === "yes" ? "Choose one to go on." : q.type === "many" ? "Choose at least one to go on." : "Write a short answer to go on.";
  if (q.type === "link" && !(/^https?:\/\//i.test(t) && URL.canParse(t))) return "Paste the full link. It starts with https://";
  return "";
}

/**
 * An application, one question at a time, on the club's own stage. Answers are kept on this device until they are sent.
 * `preview` shows the club's team what applicants will see, and sends nothing.
 */
export function ApplyForm({ a, club, who, initial, preview }: { a: FormAudition; club: FormClub; who: string; initial?: State; preview?: boolean }) {
  const [s, setS] = useState<State>(initial ?? { role: a.roles.length === 1 ? a.roles[0] : "", role2: "", answers: {} });
  const [at, setAt] = useState(initial ? 1 : 0), [warn, setWarn] = useState(""), [kept, setKept] = useState(false), [photo, setPhoto] = useState<{ id: string; name: string; url: string } | null>(null);
  const head = useRef<HTMLHeadingElement>(null), box = useRef<HTMLDivElement>(null), router = useRouter(), key = `draft:audition-${a.id}`, store = !preview && !initial;
  const asked = askedOf(a.form, s.role, s.role2), last = asked.length + 2, step = Math.min(at, last), q = asked[step - 2];

  // What was written last time comes back, for example after a call or a dead battery.
  useEffect(() => {
    if (!store) return;
    const old = localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device's storage can only be read after the page is on screen
    if (old) { setS(JSON.parse(old)); setKept(true); }
  }, [key, store]);
  const change = (next: Partial<State>) => { const n = { ...s, ...next }; setS(n); setWarn(""); if (store) localStorage.setItem(key, JSON.stringify(n)); };
  const answer = (id: string, v: string | string[]) => change({ answers: { ...s.answers, [id]: v } });

  function go(to: number) {
    if (to > step) {
      const bad = step === 1 ? (s.role ? "" : "Choose what you are applying for.") : q ? problem(q, s.answers[q.id], photo?.id === q.id) : "";
      if (bad) { setWarn(bad); (box.current?.querySelector<HTMLElement>("[data-on] input, [data-on] textarea"))?.focus(); return; }
    }
    setWarn(""); setAt(to);
    requestAnimationFrame(() => { head.current?.focus({ preventScroll: true }); if (!preview) box.current?.scrollIntoView({ block: "start", behavior: "smooth" }); });
  }
  const enter = (e: KeyboardEvent) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); go(step + 1); } };
  async function send(prev: Result, form: FormData): Promise<Result> {
    if (preview) return { ok: "This is only a preview. Nothing was sent." };
    const r = await apply(prev, form);
    if (r?.ok) { localStorage.removeItem(key); router.replace(`/clubs/${club.slug}/apply?a=${a.id}`); }
    return r;
  }

  const p = palette(club.palette), stage = { ...studio(club.palette), color: p.fg } as CSSProperties;
  const title = step === 0 ? a.title : step === 1 ? "What are you applying for?" : q ? q.label : "Check and send";
  return (
    <div className={preview ? "overflow-hidden rounded-card" : "md:grid md:min-h-[calc(100dvh-5.5rem)] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-4 md:px-4 md:pb-4"}>
      <div style={stage} className={`relative isolate flex flex-col overflow-hidden px-5 [corner-shape:squircle] ${preview ? "min-h-52 pt-5 pb-12" : "-mt-16 min-h-[17rem] pt-20 pb-14 md:sticky md:top-24 md:mt-0 md:h-[calc(100dvh-7rem)] md:rounded-card md:p-9"}`}>
        {/* The sculpture turns a little with every step. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- moves with the form, already in the right size */}
        <img src={sculpture(club.texture)} alt="" width={900} height={900} className={`sculpture absolute -z-10 object-contain transition-[rotate,scale] duration-700 ease-spring ${preview ? "-top-4 -right-8 size-56" : "-right-12 top-8 size-52 md:inset-x-0 md:top-[16%] md:mx-auto md:size-[min(36vw,56vh)]"}`}
          style={{ rotate: `${step * 14 - 8}deg`, scale: `${1 + step * 0.012}` }} />
        <p className="display max-w-[9ch] text-4xl/[.98] font-bold tracking-[-.025em] md:text-6xl/[.95]">{club.name}</p>
        <div className="mt-auto pt-6">
          <p className="font-semibold">{step === 0 ? `Apply by ${longDate(a.closes_on)}` : step < last ? `Step ${step} of ${last}` : "Last step"}</p>
          <div role="progressbar" aria-label="Your application" aria-valuemin={0} aria-valuemax={last} aria-valuenow={step} className="mt-2.5 flex gap-1">
            {Array.from({ length: last }, (_, i) => <span key={i} className="h-1.5 flex-1 rounded-full bg-current transition-opacity duration-500" style={{ opacity: i < step ? 1 : 0.28 }} />)}
          </div>
        </div>
      </div>

      <div ref={box} onKeyDown={enter} className={`relative z-10 -mt-7 scroll-mt-24 rounded-t-[2.25rem] bg-paper px-5 pt-8 [corner-shape:squircle] ${preview ? "pb-6" : "min-h-[55svh] pb-10 md:mt-0 md:grid md:rounded-card md:px-12 md:py-14"}`}>
        <ActionForm action={send} className="mx-auto flex w-full max-w-xl flex-col md:my-auto">
          <input type="hidden" name="audition" value={a.id} />
          <input type="hidden" name="role" value={s.role} /><input type="hidden" name="role2" value={s.role2} />
          <h1 ref={head} tabIndex={-1} key={step} className="text-[1.75rem]/8 outline-none [animation:rise_.5s_var(--ease-out)] md:text-4xl/10">{title}{q && !q.need && <span className="font-medium text-soft"> (optional)</span>}</h1>

          {step === 0 && <Intro a={a} count={a.form.length} kept={kept} reset={() => { localStorage.removeItem(key); setS({ role: "", role2: "", answers: {} }); setKept(false); }} />}
          {step === 1 && <Roles roles={a.roles} s={s} change={change} />}
          {asked.map(x => (
            <div key={x.id} hidden={x !== q} data-on={x === q ? "" : undefined}>
              {x.help && <p id={`${x.id}-help`} className="mt-2 text-soft">{x.help}</p>}
              <div className="mt-6"><Answer q={x} value={s.answers[x.id]} set={v => answer(x.id, v)} next={() => go(step + 1)} photo={photo?.id === x.id ? photo : null} choose={f => {
                const bad = !f ? "" : !PHOTO_TYPES.includes(f.type) ? "That is not a JPG, PNG or WebP picture." : f.size > MAX_PHOTO ? "That photo is larger than 8 MB. Choose a smaller one." : "";
                if (photo) URL.revokeObjectURL(photo.url);
                setWarn(bad); setPhoto(f && !bad ? { id: x.id, name: f.name, url: URL.createObjectURL(f) } : null);
                return !bad;
              }} /></div>
            </div>
          ))}
          {step === last && (
            <>
              <dl className="mt-6 divide-y divide-line">
                <Check label="You" value={who} />
                <Check label="Applying for" value={[s.role, s.role2 && `second choice: ${s.role2}`].filter(Boolean).join(", ")} edit={() => setAt(1)} />
                {asked.map((x, i) => <Check key={x.id} label={x.label} value={x.type === "photo" ? (photo?.id === x.id ? photo.name : s.answers[x.id] ? "Photo sent earlier" : "") : text(s.answers[x.id])} edit={() => setAt(i + 2)} />)}
              </dl>
              <p className="hint mt-5">Only the audition team of {club.name} reads this. They see your name, year and branch, not your phone or email. {initial ? "" : "You can change it until they start with it."}</p>
            </>
          )}

          <p role="alert" className="mt-4 font-semibold text-alert empty:hidden">{warn}</p>
          <div className="mt-8 flex items-center gap-3">
            {step > 0 && <button type="button" className="btn btn-line min-h-14 px-6" onClick={() => go(step - 1)}>Back</button>}
            {step < last
              ? <button type="button" className="btn min-h-14 flex-1 text-lg sm:flex-none sm:px-12" onClick={() => go(step + 1)}>{step === 0 ? "Start" : q && !q.need && !text(s.answers[q.id]) && photo?.id !== q.id ? "Skip" : "Next"}</button>
              : <Submit className="min-h-14 flex-1 text-lg sm:flex-none sm:px-12">{initial ? "Save changes" : "Send application"}</Submit>}
          </div>
        </ActionForm>
      </div>
    </div>
  );
}

function Intro({ a, count, kept, reset }: { a: FormAudition; count: number; kept: boolean; reset: () => void }) {
  const steps: [string, string][] = [["Send this form", `${count ? `${count} question${count > 1 ? "s" : ""}. ` : ""}Till ${longDate(a.closes_on)}.`], ...a.rounds.map(r => [r.name, r.about] as [string, string]), ["Result", a.results_on ? `By ${longDate(a.results_on)}. You get an alert either way.` : "You get an alert either way."]];
  return (
    <>
      {a.about && <p className="mt-3 whitespace-pre-line text-soft md:text-lg">{a.about}</p>}
      {kept && <p className="mt-5 flex flex-wrap items-center justify-between gap-x-4 rounded-inner bg-wash px-4 py-2">We kept what you wrote last time.<button type="button" className="link min-h-11" onClick={reset}>Start again</button></p>}
      <ol className="mt-7 grid">{steps.map(([name, about], i) => (
        <li key={i} className="relative flex gap-4 pb-5 last:pb-0 not-last:before:absolute not-last:before:top-9 not-last:before:bottom-0 not-last:before:left-[1.0625rem] not-last:before:w-0.5 not-last:before:bg-line">
          <span aria-hidden className="display grid size-9 shrink-0 place-items-center rounded-full bg-wash font-bold">{i + 1}</span>
          <div className="pt-1"><h2 className="text-lg/6">{name}</h2>{about && <p className="text-soft">{about}</p>}</div>
        </li>))}</ol>
      {a.prepare && <div className="mt-6 rounded-inner bg-wash p-4.5"><h2 className="text-lg/6">How to prepare</h2><p className="mt-1.5 whitespace-pre-line">{a.prepare}</p></div>}
    </>
  );
}

const ROW = "flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-inner bg-wash px-4.5 py-3 text-lg font-semibold transition-[scale,background-color,color] duration-300 ease-spring active:scale-98 has-checked:bg-marker has-checked:text-on-marker has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink";
function Roles({ roles, s, change }: { roles: string[]; s: State; change: (n: Partial<State>) => void }) {
  const others = roles.filter(r => r !== s.role);
  return (
    <div data-on="" className="mt-6">
      <fieldset><legend className="sr-only">What are you applying for?</legend>
        <div className="grid gap-2 sm:grid-cols-2">{roles.map(r => (
          <label key={r} className={ROW}><input type="radio" name="_role" className="sr-only" checked={s.role === r} onChange={() => change({ role: r, role2: s.role2 === r ? "" : s.role2 })} />{r}</label>))}</div>
      </fieldset>
      {s.role && others.length > 0 && (
        <fieldset className="mt-7 [animation:rise_.4s_var(--ease-out)]"><legend className="label">Second choice (optional)</legend>
          <div className="flex flex-wrap gap-2">{others.map(r => (
            <label key={r} className="chip bg-wash"><input type="checkbox" className="sr-only" checked={s.role2 === r} onChange={e => change({ role2: e.target.checked ? r : "" })} />{r}</label>))}</div>
        </fieldset>
      )}
    </div>
  );
}

function Answer({ q, value, set, photo, choose }: { q: Question; value?: string | string[]; set: (v: string | string[]) => void; next: () => void; photo: { name: string; url: string } | null; choose: (f?: File) => boolean }) {
  const id = useId(), described = { "aria-describedby": q.help ? `${q.id}-help` : undefined, "aria-required": q.need || undefined };
  const v = text(value);
  switch (q.type) {
    case "long": return <textarea {...described} aria-label={q.label} name={q.id} value={v} onChange={e => set(e.target.value)} maxLength={LIMITS.answer} rows={6} className="input field-sizing-content min-h-44 text-lg" />;
    case "short": return <input {...described} aria-label={q.label} name={q.id} value={v} onChange={e => set(e.target.value)} maxLength={300} className="input min-h-14 text-lg" />;
    case "link": return <input {...described} aria-label={q.label} type="url" inputMode="url" name={q.id} value={v} onChange={e => set(e.target.value)} maxLength={500} placeholder="https://" className="input min-h-14 text-lg" />;
    case "one": case "yes": return (
      <fieldset {...described}><legend className="sr-only">{q.label}</legend><div className={`grid gap-2 ${q.type === "yes" ? "grid-cols-2" : ""}`}>{(q.type === "yes" ? ["Yes", "No"] : q.options).map(o => (
        <label key={o} className={ROW}><input type="radio" name={q.id} value={o} checked={v === o} onChange={() => set(o)} className="sr-only" />{o}</label>))}</div></fieldset>
    );
    case "many": {
      const on = Array.isArray(value) ? value : [];
      return <fieldset {...described}><legend className="mb-3 text-soft">Choose all that fit.</legend><div className="flex flex-wrap gap-2">{q.options.map(o => (
        <label key={o} className="chip min-h-12 bg-wash px-5 text-lg"><input type="checkbox" name={q.id} value={o} checked={on.includes(o)} onChange={e => set(e.target.checked ? [...on, o] : on.filter(x => x !== o))} className="sr-only" />{o}</label>))}</div></fieldset>;
    }
    case "photo": return (
      <label htmlFor={id} className="relative grid min-h-52 cursor-pointer place-items-center overflow-hidden rounded-inner bg-wash text-center has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
        <input {...described} id={id} type="file" name={q.id} accept={PHOTO_TYPES.join()} className="absolute inset-0 z-10 cursor-pointer opacity-0" onChange={e => { if (!choose(e.target.files?.[0])) e.target.value = ""; }} />
        {/* eslint-disable-next-line @next/next/no-img-element -- a file on this phone, or a private photo */}
        {photo || v ? <img src={photo?.url ?? `/api/auditions/${v}`} alt="Your photo. Press to choose another." className="max-h-96 w-full object-contain" />
          : <span className="p-6"><b className="block text-lg">Choose a photo</b><span className="hint">JPG, PNG or WebP, up to 8 MB</span></span>}
      </label>
    );
  }
}

const Check = ({ label, value, edit }: { label: ReactNode; value: string; edit?: () => void }) => (
  <div className="flex items-start justify-between gap-4 py-3.5"><div className="min-w-0"><dt className="hint">{label}</dt><dd className="font-semibold break-words whitespace-pre-line">{value || <span className="font-medium text-soft">No answer</span>}</dd></div>
    {edit && <button type="button" onClick={edit} className="link min-h-11 shrink-0">Edit<span className="sr-only"> {label}</span></button>}</div>
);
