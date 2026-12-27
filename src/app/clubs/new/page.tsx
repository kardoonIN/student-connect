import { COLLEGE } from "@/college/college";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { KINDS, MAX_PENDING, myPendingClubs } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { canProposeClub, WINGS } from "@/lib/permissions";
import { NewClubForm } from "./new-club-form";

export const metadata: Metadata = { title: "Register a club" };

const STEPS = [
  ["Send the form", "Tell us what the club does and who is in charge. Choose its sculpture."],
  ["The General Secretary checks it", "You get an alert with the answer."],
  ["The page goes live", "You become its coordinator. You can then open auditions, post events and add details."],
];

export default async function NewClub() {
  const v = await getViewer();
  const waiting = v ? myPendingClubs(getDb(), v.user.id) : [];
  return (
    <Page title="Register a club" intro={`For clubs and societies of ${COLLEGE.name} that are not on Student Connect yet.`}>
      <ol className="rows mb-12">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-4"><b aria-hidden className="display grid size-9 shrink-0 place-items-center rounded-full bg-marker text-on-marker">{i + 1}</b><div><h2 className="text-lg">{title}</h2><p className="text-soft">{text}</p></div></li>
        ))}
      </ol>
      {waiting.length > 0 && (
        <Section title="Waiting for a check">
          <ul className="rows">{waiting.map(c => <li key={c.id}><Link href={`/clubs/${c.slug}`} className="link">{c.name}</Link></li>)}</ul>
        </Section>
      )}
      {!v ? (
        <Empty action={<div className="flex flex-wrap gap-3"><Link href="/signin" className="btn">Sign in</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}>
          Sign in to send the form. We need to know who will run the club&apos;s page.</Empty>
      ) : !canProposeClub(v) ? (
        <Empty>The council has to confirm your account before you can register a club. This keeps fake clubs out. You will be able to send the form as soon as you are confirmed.</Empty>
      ) : waiting.length >= MAX_PENDING ? (
        <Empty>You have {MAX_PENDING} clubs waiting for a check. You can send another one after the General Secretary answers.</Empty>
      ) : <NewClubForm kinds={KINDS} wings={WINGS} />}
    </Page>
  );
}
