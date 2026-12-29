import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { CampusPass } from "@/components/pass";
import { Empty, NoAccess, Page } from "@/components/ui";
import { demoAllowed, requireViewer } from "@/lib/auth";
import { COLLEGE_MAIL } from "@/lib/contact";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { lastMail } from "@/lib/mail";
import { enterCode, otherEmail, sendAgain } from "./actions";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function Verify() {
  const v = await requireViewer(), { user } = v, alumni = user.kind === "alumni";
  if (user.suspended) return <NoAccess>Your account is suspended. Please speak to the student council.</NoAccess>;
  if (user.verified && user.email_ok) return <Page title="You are all set"><Empty action={<Link href="/" className="btn">Go to Home</Link>}>Your email and your account are confirmed.</Empty></Page>;
  if (user.email_ok) return (
    <Page title="Your email is confirmed" intro="The student council checks each new person before chat, applications and papers open. You get an alert when they are done.">
      <CampusPass name={user.name} line={whoLine(user)} status="Council is checking" clubs={[]} />
      <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/start" className="btn">Get started meanwhile</Link><Link href="/clubs" className="btn btn-line">See the clubs</Link></div>
    </Page>
  );
  // Never in production: there the code is only in the letter.
  const letter = demoAllowed() ? lastMail(getDb(), user.email) : undefined;
  return (
    <Page title="Enter your code" intro={<>Check <b className="wrap-anywhere">{user.email}</b> for a 6-digit code. It expires 15 minutes after you request it.</>}>
      {letter && (
        <aside aria-label="Test letter" className="mb-5 rounded-card border-2 border-dashed border-field p-5">
          <p className="hint">This shows only on a development computer. No email was really sent.</p>
          <p className="mt-2 whitespace-pre-line">{letter.body}</p>
        </aside>
      )}
      <ActionForm action={enterCode} className="grid gap-6">
        <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6}" title="6 numbers" maxLength={12} required autoFocus
          className="input display min-h-16 text-center text-3xl font-bold tracking-[.3em] tabular-nums" />
        <Submit className="min-h-14 text-lg">Confirm</Submit>
      </ActionForm>
      <div className="mt-6 grid gap-4 px-1">
        <p className="hint">Look in the spam folder too. Nothing there?</p>
        <ActionForm action={sendAgain}><Submit className="btn-line btn-small">Send a new code</Submit></ActionForm>
        <details>
          <summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">I typed the wrong email</summary>
          <ActionForm action={otherEmail} reset className="mt-2 grid max-w-md gap-4">
            <Field label="Correct email" name="email" type="email" autoComplete="email" required hint={alumni ? undefined : `Your college mail, ending in ${COLLEGE_MAIL}.`} />
            <Submit className="sm:justify-self-start">Send the code there</Submit>
          </ActionForm>
        </details>
      </div>
    </Page>
  );
}
