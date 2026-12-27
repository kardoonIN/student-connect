import { COLLEGE } from "@/college/college";
import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/form";
import type { ThingName } from "@/components/club";
import { ThingSwatch } from "@/components/hub";
import { Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { longDate, utcToIST } from "@/lib/format";
import { accept } from "./actions";

export const metadata: Metadata = { title: "Rules of use" };

const RULES: { thing: ThingName; title: string; points: string[] }[] = [
  { thing: "pass", title: "One real account each", points: [
    `Student Connect is only for students and alumni of ${COLLEGE.name}.`, "Use your own name, year and branch. Keep one account.", "Do not share your account or password, not even with a friend."] },
  { thing: "people", title: "Be decent to people", points: [
    "No ragging, harassment, threats or hate. Not as a joke either.", "Do not post someone’s photo or phone number unless they said yes.", "No spam, no selling of accounts, no leaked papers."] },
  { thing: "stamp", title: "What the council can see", points: [
    "Your email and phone number, only to check who you are.", "Anything that someone reports: the message, post or moment, and who reported it.", "It can’t open your private chats or your close circle. Only a message that someone reports from them reaches it.", "Audition answers go to that club’s team, not to the council."] },
  { thing: "flag", title: "If someone breaks these rules", points: [
    "The council can take down what they posted.", "It can suspend the account. A suspended person can’t post, chat or apply.", "Ragging can be reported to the institute and the police."] },
];

export default async function Terms() {
  const v = await getViewer();
  return (
    <Page title="Rules of use" intro="Short, and in plain words.">
      <p className="mb-6 rounded-inner bg-marker px-5 py-3.5 font-semibold text-on-marker">Draft. [To be approved by the institute]</p>
      <div className="grid gap-4">{RULES.map(r => (
        <section key={r.title} className="card relative p-5 md:p-7">
          <ThingSwatch thing={r.thing} className="mb-4 size-16" />
          <h2>{r.title}</h2>
          <ul className="mt-3 grid max-w-prose gap-2.5">{r.points.map(p => <li key={p}>{p}</li>)}</ul>
        </section>
      ))}</div>
      <section className="card mt-4 p-5 md:p-7">
        <h2>Need help now?</h2>
        <p className="mt-2">The national anti-ragging helpline is free and open all day.</p>
        <a className="btn mt-4" href="tel:18001805522">Call 1800-180-5522</a>
      </section>
      {v && !v.user.suspended && <div className="mt-8">{v.user.terms_at ? <p className="hint">You accepted these rules on {longDate(utcToIST(v.user.terms_at))}.</p>
        : <ActionForm action={accept}><Submit className="min-h-14 w-full text-lg">I accept these rules</Submit></ActionForm>}</div>}
    </Page>
  );
}
