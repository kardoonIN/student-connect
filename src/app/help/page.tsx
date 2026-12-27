import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Summary } from "@/components/fold";
import { Page, RowLink, Section } from "@/components/ui";
import { HELPLINES } from "@/college/college";
import { COMPLAINTS, FEEDBACK_FORM } from "@/lib/hostel";

export const metadata: Metadata = { title: "Help", description: "Emergency numbers, complaint links and how to report something." };

const REPORT: [string, ReactNode][] = [
  ["A person", "Open their profile and tap Report. You can also block them, and then you don't see each other any more."],
  ["A message in a chat", "Tap the message and choose Report or block. The council sees that message and who sent it."],
  ["A team, a plan, a listing or a club update", "Open it and tap Report under it."],
  ["Something broken in your hostel", <>Tell your secretary under <Link href="/hostel/issues" className="link">hostel issues</Link>.</>],
  ["Something else about the app", "Meet a General Secretary of the student council. If you forgot your password, bring your college ID."],
];

/** Opens without signing in. The numbers come first, because someone may be in a hurry. */
export default function Help() {
  return (
    <Page title="Help">
      <section aria-label="Call now" className="mb-10 grid gap-3 md:mb-14">{HELPLINES.map((c, i) => (
        <a key={c.tel} href={`tel:${c.tel}`} className={`flex min-h-22 items-center justify-between gap-4 rounded-card px-5 py-4 transition-[scale] duration-500 ease-spring [corner-shape:squircle] active:scale-97 md:px-7 ${i ? "bg-paper" : "bg-hot text-on-hot"}`}>
          <span><span className="block font-semibold">{c.name}</span><span className="block text-[.9375rem]/5">{c.line}</span></span>
          <span className={`display font-bold tracking-tight whitespace-nowrap tabular-nums ${c.show.length > 4 ? "text-xl md:text-3xl" : "text-4xl md:text-5xl"}`}><span className="sr-only">Call </span>{c.show}</span>
        </a>
      ))}</section>
      <Section title="Find your way"><ul className="rows"><RowLink href="/explore" title="What you can do here" note="Every tool of the app, by what you want to do" /></ul></Section>
      <Section title="Complain to the institute"><ul className="rows">
        <li><a className="font-semibold hover:underline" href={COMPLAINTS} target="_blank" rel="noreferrer">Make a complaint</a><p className="hint">The institute&apos;s own complaint system</p></li>
        <li><a className="font-semibold hover:underline" href={FEEDBACK_FORM} target="_blank" rel="noreferrer">Hostel feedback form</a><p className="hint">About your hostel or mess</p></li>
        <li><a className="font-semibold hover:underline" href="https://www.antiragging.in" target="_blank" rel="noreferrer">Report ragging online</a><p className="hint">antiragging.in</p></li>
      </ul></Section>
      <Section title="Report something in Student Connect">
        <div className="rows">{REPORT.map(([what, how]) => (
          <details key={what}><Summary>{what}</Summary><p className="mt-1.5 max-w-prose">{how}</p></details>
        ))}</div>
        <p className="hint mt-3">Reports go to the student council, with your name. The person you report is not told who it was.</p>
      </Section>
      <p className="hint">Names of towns come from <a className="link" href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a>, used under <a className="link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Small villages may be missing. You can type those yourself.</p>
    </Page>
  );
}
