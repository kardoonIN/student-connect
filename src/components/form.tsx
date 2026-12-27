"use client";
import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { Result } from "@/lib/act";
import { fill } from "@/lib/fill";
import { longDate } from "@/lib/format";
import { ask } from "./ask";
import { Icon } from "./icons";
import { useTyped, When } from "./when";

const Pending = createContext(false);

type Box = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Wrong = { text: string; top: number; left: number };
/** What is wrong with a box, in simple words. */
function problem(el: Box) {
  const v = el.validity, date = el.type === "date", { min = "", max = "" } = el as HTMLInputElement;
  if (v.badInput) return date || el.type === "time" ? "This is not complete yet." : "Write a number here.";
  if (v.valueMissing) return el.type === "checkbox" ? "Tick this box to go on." : date ? "Choose a date." : el.type === "time" ? "Choose a time." : el.type === "file" ? "Choose a file." : el.type === "radio" || el instanceof HTMLSelectElement ? "Choose one." : "Fill this in.";
  if (v.rangeUnderflow) return date ? `Choose ${longDate(min)} or later.` : `The least is ${min}.`;
  if (v.rangeOverflow) return date ? `Choose ${longDate(max)} or earlier.` : `The most is ${max}.`;
  if (v.tooShort) return `Write at least ${(el as HTMLInputElement).minLength} letters.`;
  if (v.typeMismatch && el.type === "email") return "Write a full email address.";
  if (v.patternMismatch && el.title) return `${el.title}.`;
  return el.validationMessage;
}

/**
 * A form that runs a server action and shows its message.
 * What the person typed stays in place if there is an error. `reset` clears it after success.
 */
export function ActionForm({ action, children, className, reset = false, quiet = false, draft }: {
  action: (prev: Result, form: FormData) => Promise<Result>; children: ReactNode; className?: string; reset?: boolean; quiet?: boolean;
  /** A name for this form. What the person types is then kept on their device until it is sent, even if the page closes. */
  draft?: string;
}) {
  // Told straight from the action, because a big success often replaces this form with something else.
  const [state, run, pending] = useActionState(async (prev: Result, form: FormData) => {
    const r = await action(prev, form);
    if (r?.big) dispatchEvent(new CustomEvent("celebrate", { detail: r.ok }));
    if (draft && r?.ok) localStorage.removeItem("draft:" + draft);
    return r;
  }, null);
  const ref = useRef<HTMLFormElement>(null), [wrong, setWrong] = useState<Wrong | null>(null);
  useEffect(() => { if (state?.ok && reset) ref.current?.reset(); }, [state, reset]);
  const saved = useDraft(ref, draft);
  return (
    <form ref={ref} action={run} className={`relative ${className ?? ""}`} onInput={() => wrong && setWrong(null)} onInvalidCapture={e => {
      // The browser tells every wrong box in turn. Only the first one gets a message, in our own words.
      e.preventDefault();
      const el = e.target as Box, form = e.currentTarget;
      if (el !== form.querySelector(":is(input, select, textarea):invalid")) return;
      el.focus({ preventScroll: true });
      const at = (el.classList.contains("sr-only") ? el.closest("fieldset") ?? el.parentElement! : el), edge = form.getBoundingClientRect(), r = at.getBoundingClientRect();
      at.scrollIntoView({ block: "center" });
      setWrong({ text: problem(el), top: r.bottom - edge.top + 8, left: Math.max(0, r.left - edge.left) });
    }} onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => run(data));
    }}>
      {saved && <p className="flex flex-wrap items-center justify-between gap-2 rounded-inner bg-wash px-4 py-2.5 text-[.9375rem]">We kept what you wrote last time.
        <button type="button" className="link min-h-11" onClick={saved}>Start again</button></p>}
      <Pending value={pending}>{children}</Pending>
      {wrong && <p role="alert" className="wrong" style={{ top: wrong.top, left: wrong.left }}>{wrong.text}</p>}
      <p role="status" className={state?.error ? "mt-3 font-semibold text-alert" : quiet || state?.big ? "sr-only" : "mt-3 font-semibold text-good empty:hidden"}>{state?.error ?? state?.ok}</p>
    </form>
  );
}

/** Keeps typed text on this device. Never keeps passwords, files or hidden values. Returns a way to clear it when something was brought back. */
function useDraft(ref: React.RefObject<HTMLFormElement | null>, name?: string) {
  const [clear, setClear] = useState<(() => void) | null>(null);
  useEffect(() => {
    const form = ref.current;
    if (!form || !name) return;
    const key = "draft:" + name;
    const boxes = () => [...form.elements].filter((e): e is HTMLInputElement | HTMLTextAreaElement => (e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && ["text", "url", "search", "date", "time", "number"].includes(e.type))) && !!e.name);
    const old = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, string>;
    let found = false;
    for (const b of boxes()) if (old[b.name] && !b.value) { fill(b, old[b.name]); found = true; }
    if (found) setClear(() => () => { localStorage.removeItem(key); for (const b of boxes()) fill(b, b.defaultValue); setClear(null); });
    const keep = () => { const now = Object.fromEntries(boxes().filter(b => b.value && b.value !== b.defaultValue).map(b => [b.name, b.value])); if (Object.keys(now).length) localStorage.setItem(key, JSON.stringify(now)); else localStorage.removeItem(key); };
    form.addEventListener("input", keep);
    return () => form.removeEventListener("input", keep);
  }, [ref, name]);
  return clear;
}

/** Full-screen tick after a big success. Goes away by itself, or on a tap. Lives once in the layout. */
export function Celebration() {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => { setText((e as CustomEvent<string>).detail); navigator.vibrate?.([12, 40, 24]); clearTimeout(timer); timer = setTimeout(() => setText(""), 2400); };
    addEventListener("celebrate", show);
    return () => { removeEventListener("celebrate", show); clearTimeout(timer); };
  }, []);
  return (
    <div role="status" onClick={() => setText("")}>{text && (
      <div className="fixed inset-0 z-50 grid place-content-center justify-items-center gap-6 bg-[#0b7a48] p-8 text-center text-white [animation:bloom_.6s_var(--ease-out)]">
        <svg aria-hidden width="132" height="132" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" className="[animation:turn-in_.7s_var(--ease-spring)]">
          <circle cx="60" cy="60" r="52" opacity=".28" /><path d="m37 62 16 16 31-34" pathLength="1" strokeDasharray="1" className="[animation:tick_.45s_.2s_var(--ease-out)_backwards]" />
        </svg>
        <p className="display max-w-[18ch] text-3xl/9 font-bold tracking-tight">{text}</p>
      </div>
    )}</div>
  );
}

export function Submit({ children, className = "", confirm, ...rest }: ComponentProps<"button"> & { confirm?: string }) {
  const pending = useContext(Pending);
  return <button type="submit" {...rest} disabled={pending || rest.disabled} className={`btn ${className}`}
    onClick={async e => {
      if (!confirm) return;
      e.preventDefault();
      const b = e.currentTarget, form = b.form!;
      if (!form.noValidate && !b.formNoValidate && !form.reportValidity()) return;
      if (await ask({ text: confirm, yes: b.innerText.replace(/\s+/g, " ").trim(), danger: b.classList.contains("btn-danger") }) && b.isConnected) form.requestSubmit(b);
    }}>{children}</button>;
}

type FieldProps = { label: string; hint?: string; name?: string };

/** Ready answers under a box. One tap fills it, or adds to what is already there when `add` is set. */
function Ideas({ box, ideas, add }: { box: string; ideas: readonly string[]; add?: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">{ideas.map(i => (
      <button key={i} type="button" className="chip min-h-10 bg-wash px-4 text-left text-[.9375rem] whitespace-normal" onClick={() => {
        const el = document.getElementById(box) as HTMLInputElement | HTMLTextAreaElement;
        fill(el, add && el.value.trim() ? `${el.value.trimEnd()}${el instanceof HTMLTextAreaElement ? "\n" : ", "}${i}` : i); el.focus();
      }}>{i}</button>
    ))}</div>
  );
}
/** Letters left, shown only near the limit. */
function Left({ box, max }: { box: string; max?: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const el = document.getElementById(box) as HTMLInputElement | null;
    if (!el || !max || max < 60) return;
    const count = () => setLeft(max - el.value.length);
    count(); el.addEventListener("input", count);
    return () => el.removeEventListener("input", count);
  }, [box, max]);
  return left !== null && left < 40 ? <p aria-live="polite" className="hint mt-1">{left} letters left</p> : null;
}
/** Less and more, for a small number, as one pill with a line in the middle. The number beside it can still be typed. */
function Steps({ box, by, min, max }: { box: string; by: number; min: number; max: number }) {
  const value = useTyped(useCallback(() => document.getElementById(box) as HTMLInputElement | null, [box]));
  const change = (n: number) => { fill(document.getElementById(box) as HTMLInputElement, String(value ? Math.max(min, Math.min(max, Number(value) + n)) : Math.max(min, n))); navigator.vibrate?.(3); };
  return <span className="steps">{([["Less", "minus", -by, !value || Number(value) <= min], ["More", "plus", by, !!value && Number(value) >= max]] as const).map(([name, icon, n, stop]) => (
    <button key={name} type="button" aria-label={name} aria-describedby={`${box}l`} aria-controls={box} aria-disabled={stop || undefined} onClick={() => { if (!stop) change(n); }}><Icon name={icon} size={20} /></button>
  ))}</span>;
}
/** The first few known answers that fit what is being typed. */
function Known({ box, all }: { box: string; all: readonly string[] }) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const el = document.getElementById(box) as HTMLInputElement, read = () => setTyped(el.value.trim().toLowerCase());
    el.addEventListener("input", read);
    return () => el.removeEventListener("input", read);
  }, [box]);
  const fits = typed.length > 1 ? all.filter(a => a.toLowerCase().includes(typed) && a.toLowerCase() !== typed).slice(0, 4) : [];
  return fits.length ? <Ideas box={box} ideas={fits} /> : null;
}
type Helpers = { ideas?: readonly string[]; addIdeas?: boolean };
/** `stepper` adds less and more buttons that count by that much. `known` offers answers while the person types. */
export function Field({ label, hint, ideas, addIdeas, stepper, known, ...input }: FieldProps & Helpers & { stepper?: number; known?: readonly string[] } & ComponentProps<"input">) {
  const id = useId();
  const { type } = input;
  if (type === "date" || type === "time") return (
    <div><When {...input} label={label} type={type as "date" | "time"} describedBy={hint ? id + "h" : undefined} />{hint && <p id={id + "h"} className="hint mt-1">{hint}</p>}</div>);
  return (
    <div><label className="label" id={id + "l"} htmlFor={id}>{label}</label>
      <div className={stepper ? "flex items-center gap-1.5" : "relative"}><input id={id} className={`input ${stepper ? "count" : ""}`} placeholder={stepper ? "0" : undefined} aria-describedby={hint ? id + "h" : undefined} {...input} />
        {stepper && <Steps box={id} by={stepper} min={Number(input.min ?? 0)} max={Number(input.max ?? 999)} />}</div>
      {known && <Known box={id} all={known} />}
      {hint && <p id={id + "h"} className="hint mt-1">{hint}</p>}
      {ideas && <Ideas box={id} ideas={ideas} add={addIdeas} />}<Left box={id} max={input.maxLength} /></div>
  );
}
export function Area({ label, hint, ideas, addIdeas, ...input }: FieldProps & Helpers & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <div><label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} className="input field-sizing-content" aria-describedby={hint ? id + "h" : undefined} {...input} />
      {hint && <p id={id + "h"} className="hint mt-1">{hint}</p>}
      {ideas && <Ideas box={id} ideas={ideas} add={addIdeas} />}<Left box={id} max={input.maxLength} /></div>
  );
}
export function Choice({ label, hint, children, ...input }: FieldProps & ComponentProps<"select">) {
  const id = useId();
  return (
    <div><label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input" aria-describedby={hint ? id + "h" : undefined} {...input}>{children}</select>
      {hint && <p id={id + "h"} className="hint mt-1">{hint}</p>}</div>
  );
}

/** One thing that is on or off. For "I agree" use a tick box. */
export function Switch({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="fields"><label className="flex min-h-15.5 items-center justify-between gap-4 py-2.5 pr-3.5 pl-4.5"><span>{label}{hint && <span id={id} className="hint block">{hint}</span>}</span>
      <input type="checkbox" role="switch" aria-describedby={hint ? id : undefined} className="switch" {...input} /></label></div>
  );
}

/** Search as one rounded bar with its button inside. Works without JavaScript. */
export function SearchBox({ label, ...input }: { label: string } & ComponentProps<"input">) {
  return (
    <div className="relative">
      <input type="search" aria-label={label} className="input min-h-12 rounded-full border-transparent bg-ink/7 pr-4 pl-12" {...input} />
      <button aria-label="Search" className="absolute inset-y-0 left-1 grid w-11 place-items-center rounded-full text-soft"><Icon name="search" size={21} /></button>
    </div>
  );
}

/** Sends the form around it as soon as a choice inside changes. */
export function SendOnChange({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className} onChange={e => (e.target as unknown as HTMLSelectElement).form?.requestSubmit()}>{children}</div>;
}

/** Who may see this. `options` maps an audience to the words for it. */
export function AudiencePicker({ value = "everyone", options }: { value?: string; options: Record<string, string> }) {
  return (
    <fieldset><legend className="label">Who can see this?</legend>
      <div className="flex flex-wrap gap-2">{Object.entries(options).map(([id, text]) => (
        <label key={id} className="chip bg-wash"><input type="radio" name="audience" value={id} defaultChecked={id === value} className="sr-only" />{text}</label>
      ))}</div>
    </fieldset>
  );
}
