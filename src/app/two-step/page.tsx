import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/signin/actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { QR } from "@/components/qr";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { demoAllowed, getViewer, sessionKey, stepIsOpen } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural } from "@/lib/format";
import { lastMail } from "@/lib/mail";
import { isOn } from "@/lib/sessions";
import { appLink, keyText, needsTwoStep, setUpKey, sparesLeft } from "@/lib/two-step";
import { off, pass, start } from "./actions";
import { SetUp } from "./set-up";

export const metadata: Metadata = { title: "Two-step sign-in" };

const Code = ({ label, big }: { label: string; big?: boolean }) =>
  <Field label={label} name="code" autoComplete="one-time-code" autoCapitalize="characters" maxLength={14} required autoFocus={big} hint="Or type one of your spare codes."
    className={big ? "input display min-h-16 text-center text-2xl font-bold tracking-[.2em] tabular-nums" : "input"} />;

export default async function TwoStep({ searchParams }: PageProps<"/two-step">) {
  const v = await getViewer(), db = getDb(), { next } = await searchParams;
  if (!v) {
    if (!await stepIsOpen()) redirect("/signin");
    return (
      <Page title="Enter your code" intro="Open your authenticator app and type the 6 numbers for Student Connect.">
        <ActionForm action={pass} className="grid gap-6">
          <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
          <Code label="Code from the app" big />
          <Submit className="min-h-14 text-lg">Sign in</Submit>
        </ActionForm>
        <div className="mt-6 grid justify-items-start gap-2 px-1">
          <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">I lost my phone and my spare codes</summary><p className="mt-1">Meet the platform admin with your college ID. They can turn this step off, and you set it up again.</p></details>
          <form action={signOut}><button className="link min-h-11">Use another account</button></form>
        </div>
      </Page>
    );
  }
  if (isOn(db, v.user.id)) {
    const left = sparesLeft(db, v.user.id);
    return (
      <Page title="Two-step sign-in is on" intro="After your password, Student Connect asks for a code from your phone. This device stays signed in for 30 days, or until nobody uses it for 14.">
        <Section title="Spare codes"><Empty>{left ? `You have ${plural(left, "spare code")} left. Each one works once.` : "You have no spare codes left."} For new ones, turn this off below and set it up again.</Empty></Section>
        <Section title="New phone, or new spare codes?">
          <ActionForm action={off} className="grid gap-6">
            <p>Turn it off here, then set it up again. Your council tools stay closed in between.</p>
            <Code label="Code from the app" />
            <Submit className="btn-danger justify-self-start">Turn off</Submit>
          </ActionForm>
        </Section>
      </Page>
    );
  }
  if (!needsTwoStep(v)) return <NoAccess>Two-step sign-in is for people with a council post.</NoAccess>;
  const secret = setUpKey(db, v, await sessionKey());
  if (!secret) return (
    <Page title="Two-step sign-in" intro="Your council post opens accounts, reports and roles. A stolen password alone must never be enough for that.">
      <div>
        <p className="max-w-prose">From now on you sign in with your password and a code from your phone. You need the phone and your college mail. It takes two minutes.</p>
        <ActionForm action={start} className="mt-5"><Submit>Send me a code and start</Submit></ActionForm>
      </div>
      <p className="mt-6 px-1"><Link href="/" className="link">Later. I only need the student part now</Link></p>
    </Page>
  );
  // Never in production: there the code is only in the letter.
  const letter = demoAllowed() ? lastMail(db, v.user.email) : undefined;
  return (
    <Page title="Two-step sign-in">
      <SetUp link={appLink(secret, v.user.email)} secret={keyText(secret)} email={v.user.email} qr={<QR text={appLink(secret, v.user.email)} label="QR code for your authenticator app" className="w-40 shrink-0 rounded-inner" />} letter={letter && (
        <aside aria-label="Test letter" className="mb-5 rounded-card border-2 border-dashed border-field p-5">
          <p className="hint">This shows only on a development computer. No email was really sent.</p>
          <p className="mt-2 whitespace-pre-line">{letter.body}</p>
        </aside>
      )}>
        <ActionForm action={start} className="mt-6 px-1"><p className="hint mb-2">No email? A new code also makes a new key, so add it to the app again.</p><Submit className="btn-line btn-small">Send a new code</Submit></ActionForm>
      </SetUp>
    </Page>
  );
}
