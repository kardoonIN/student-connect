import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ActionForm, SearchBox, SendOnChange, Submit } from "@/components/form";
import { PersonCard, PersonRow } from "@/components/person";
import { Empty, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural, whoLine, yearName } from "@/lib/format";
import { ALUMNI_BRANCHES, INTERESTS } from "@/lib/options";
import { findPeople, myPeople, suggestPeople, talkRequests } from "@/lib/people";
import { isVerified } from "@/lib/permissions";
import { answer } from "../chat/actions";

export const metadata: Metadata = { title: "People" };

const SELECT = "input min-h-11 w-auto rounded-full border-0 py-1.5 pr-10 pl-4.5 font-semibold data-on:ring-2 data-on:ring-ink";

export default async function People({ searchParams }: PageProps<"/people">) {
  const v = await getViewer();
  if (!isVerified(v)) return (
    <Page title="People"><Empty action={v ? undefined : <div className="flex flex-wrap gap-3"><Link href="/signin" className="btn">Sign in</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}>
      {v ? "You can find and connect with people after the student council confirms your account." : "Find students by year, branch and interest, and alumni who offer help. Sign in with a confirmed account to start."}
    </Empty></Page>
  );
  const db = getDb(), params = await searchParams, get = (k: string) => (typeof params[k] === "string" ? params[k].trim().slice(0, 80) : "");
  const f = { q: get("q"), year: get("year"), branch: get("branch"), interest: get("interest"), help: get("help") === "1" };
  const filtered = !!(f.q || f.year || f.branch || f.interest || f.help), mine = JSON.parse(v.user.interests) as string[];
  const found = findPeople(db, v, f);
  const asks = filtered ? [] : talkRequests(db, v), known = filtered ? [] : myPeople(db, v), maybe = filtered ? [] : suggestPeople(db, v);
  return (
    <Page wide thing="people" title="People" intro="Students and alumni who chose to be found. Connect with someone to chat privately.">
      <Form action="/people" role="search" className="mb-8 grid gap-3">
        <SearchBox key={f.q} name="q" label="Name or skill" placeholder="Search a name or a skill" defaultValue={f.q} maxLength={80} autoComplete="off" />
        <SendOnChange key={JSON.stringify(f)} className="scroller snap-none gap-2">
          <select name="year" aria-label="Year" defaultValue={f.year} data-on={f.year ? "" : undefined} className={SELECT}><option value="">Any year</option>{[1, 2, 3, 4].map(y => <option key={y} value={y}>{yearName(y)}</option>)}<option value="alumni">Alumni</option></select>
          <select name="branch" aria-label="Branch" defaultValue={f.branch} data-on={f.branch ? "" : undefined} className={SELECT}><option value="">Any branch</option>{ALUMNI_BRANCHES.map(b => <option key={b}>{b}</option>)}</select>
          <select name="interest" aria-label="Interest" defaultValue={f.interest} data-on={f.interest ? "" : undefined} className={SELECT}><option value="">Any interest</option>{INTERESTS.map(i => <option key={i}>{i}</option>)}</select>
          <label className="chip"><input type="checkbox" name="help" value="1" defaultChecked={f.help} className="sr-only" />Offers help</label>
        </SendOnChange>
      </Form>

      {asks.length > 0 && (
        <Section title="Waiting for your answer">
          <ul className="grid gap-3 md:grid-cols-2">{asks.map(p => (
            <li key={p.id}><ActionForm action={answer} quiet className="flex flex-wrap items-center gap-3 rounded-card bg-marker p-4 text-on-marker">
              <input type="hidden" name="slug" value={p.slug} /><Avatar id={p.id} name={p.name} size={52} />
              <p className="min-w-40 flex-1"><Link href={`/people/${p.id}`} className="font-semibold">{p.name}</Link><span className="block text-[.9375rem] opacity-80">{whoLine(p)}</span></p>
              <Submit name="answer" value="accept" className="btn-small bg-on-marker text-marker hover:bg-on-marker/85">Accept</Submit>
              <Submit name="answer" value="decline" className="btn-small bg-on-marker/15 text-on-marker hover:bg-on-marker/25">Decline</Submit>
            </ActionForm></li>
          ))}</ul>
        </Section>
      )}

      {known.length > 0 && (
        <Section title="Your connections">
          <ul className="scroller scroller-full snap-none gap-2">{known.map(p => (
            <li key={p.id} className="w-21 text-center"><Link href={`/chat/${p.slug}`} className="grid justify-items-center gap-1.5 text-[.8125rem]/4 font-medium"><Avatar id={p.id} name={p.name} size={64} />{p.name}</Link></li>
          ))}</ul>
        </Section>
      )}

      {maybe.length > 0 && (
        <Section title="People you may know">
          <ul className="scroller scroller-full gap-3">{maybe.map(p => <li key={p.id} className="flex w-56"><PersonCard p={p} mine={mine} className="w-full" /></li>)}</ul>
        </Section>
      )}

      <Section title={filtered ? <span role="status">{plural(found.length, "person", "people")}</span> : "Everyone"} more={filtered && <Link href="/people" className="chip">Clear filters</Link>}>
        {found.length ? <ul className="rows md:grid md:grid-cols-2 md:[&>:nth-child(2)]:before:hidden">{found.map(p => <PersonRow key={p.id} p={p} mine={mine} />)}</ul>
          : <Empty action={filtered && <Link href="/people" className="btn btn-line">Clear filters</Link>}>{filtered ? "No one matches yet. Try fewer filters. Only people who chose to be found show up here." : "Nobody has chosen to be found yet. Be the first: turn it on in Me."}</Empty>}
      </Section>
      <div className="hint grid max-w-prose gap-2">
        {!v.user.listed && <p>You are not in this list. To let others find you, open <Link className="link" href="/me">Me</Link> and turn on “Let students find me”.</p>}
        <p>Someone bothering you? Open their profile and choose Block or Report. You can also <Link className="link" href="/me#privacy">choose who can ask to connect</Link>.</p>
      </div>
    </Page>
  );
}
