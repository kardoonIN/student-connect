"use client";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Field } from "@/components/form";
import { done, finish } from "./actions";

const digits = { inputMode: "numeric", autoComplete: "one-time-code", pattern: "\\s*(\\d\\s*){6}", title: "6 numbers", maxLength: 12, required: true } as const;

/** Adds the key to an app on the phone, checks one code, and then shows only the spare codes, this one time. */
export function SetUp({ link, secret, email, letter, qr, children }: { link: string; secret: string; qr: ReactNode; email: string; letter: ReactNode; children: ReactNode }) {
  const [state, run, pending] = useActionState(finish, null), [copied, setCopied] = useState(""), codes = state?.ok, title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (codes) title.current?.focus(); }, [codes]);
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setCopied(text));
  if (codes) return (
    <section className="card grid gap-5 p-5 md:p-8">
      <div><h2 ref={title} tabIndex={-1} className="scroll-mt-28 outline-none">It is on. Now keep your spare codes</h2>
        <p className="mt-2 text-soft">If you lose your phone, one of these lets you in. Each works once. Write them on paper or save them somewhere safe. We cannot show them again.</p></div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-inner bg-wash p-4 text-[.9375rem] font-semibold tabular-nums">{codes.split("\n").map(c => <li key={c}>{c}</li>)}</ul>
      <div className="flex flex-wrap gap-2.5"><button type="button" className="btn btn-line" onClick={() => copy(codes)}>{copied === codes ? "Copied" : "Copy them"}</button>
        <form action={done}><button className="btn">I have saved them</button></form></div>
    </section>
  );
  return (<>
    {letter}
    <ol className="grid gap-3 md:gap-4">
      <li className="card p-5 md:p-7">
        <h2>1. Add Student Connect to an authenticator app</h2>
        <p className="mt-2 text-soft">Google Authenticator and Microsoft Authenticator are free, and any other works too.</p>
        <a href={link} className="btn btn-line mt-4">Open my authenticator app</a>
        <div className="mt-5 flex items-center gap-4">{qr}<p>On a computer? Scan this with the app.</p></div>
        <p className="mt-5">Nothing works? Choose “Enter a setup key” in the app and type this:</p>
        <p className="mt-2 rounded-inner bg-wash px-4 py-3 font-semibold tracking-wide wrap-anywhere">{secret.match(/.{4}/g)!.join(" ")}</p>
        <button type="button" className="link mt-1 min-h-11" onClick={() => copy(secret)}>{copied === secret ? "Copied" : "Copy the key"}</button>
        <p className="hint">Never send this key to anyone.</p>
      </li>
      <li className="card p-5 md:p-7">
        <h2>2. Type both codes</h2>
        <form action={run} className="mt-4 grid gap-5">
          <Field label="Code from your email" name="email" {...digits} hint={`We sent it to ${email}.`} />
          <Field label="Code from the app" name="app" {...digits} hint="It changes every 30 seconds." />
          <button className="btn justify-self-start" disabled={pending}>Turn on two-step sign-in</button>
          <p role="status" className="font-semibold text-alert empty:hidden">{state?.error}</p>
        </form>
      </li>
    </ol>
    {children}
  </>);
}
