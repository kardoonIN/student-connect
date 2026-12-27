import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Summary } from "@/components/fold";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { longDate, plural, todayIST, utcToIST, whoLine } from "@/lib/format";
import * as h from "@/lib/hostel";
import { runsHostel } from "@/lib/permissions";
import { answer, decide, facts, remove, removeIssue } from "../actions";
import { Which } from "../which";

export const metadata: Metadata = { title: "Secretary's desk" };

export default async function Desk({ searchParams }: PageProps<"/hostel/desk">) {
  const v = await requireViewer(), db = getDb(), mine = h.hostelsFor(db, v, runsHostel), want = (await searchParams).h;
  if (!mine.length) return <NoAccess>Only a mess secretary can open this. The student council gives that post.</NoAccess>;
  const x = h.hostelBySlug(db, (mine.find(m => m.slug === want) ?? mine[0]).slug)!;
  const waiting = h.waitingToJoin(db, v, x.id), living = h.residents(db, v, x.id), issues = h.issues(db, v, x.id), open = issues.filter(i => i.status !== "done"), me = v.user.id;
  return (
    <Page title={x.name} intro="Secretary's desk">
      <Which hostels={mine} now={x.slug} />
      <Section title={waiting.length ? `Waiting to join (${waiting.length})` : "Waiting to join"}>
        {waiting.length ? <>
          <p className="mb-3">Check the hostel ID in person before you confirm. The chat, menu and notices open for that person at once.</p>
          <ul className="grid gap-3">{waiting.map(p => (
            <li key={p.id} className="card p-5">
              <div className="flex items-center gap-3.5"><Avatar id={p.id} name={p.name} size={52} /><div><h3>{p.name}</h3><p className="hint">{whoLine(p)}. Asked on {longDate(utcToIST(p.at))}</p></div></div>
              {p.id === me ? <p className="mt-3">Someone else has to confirm you.</p> : <ActionForm action={decide} className="mt-4">
                <input type="hidden" name="person" value={p.id} />
                <details className="mb-3"><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Till {longDate(h.yearEnd())}</summary><div className="fields"><Field label="Lives here till" name="until" type="date" required min={todayIST()} defaultValue={h.yearEnd()} hint="After this day the person asks again." /></div></details>
                <div className="flex flex-wrap gap-2.5"><Submit name="answer" value="yes">Confirm<span className="sr-only"> {p.name}</span></Submit><Submit name="answer" value="no" className="btn-danger">Refuse<span className="sr-only"> {p.name}</span></Submit></div>
              </ActionForm>}
            </li>
          ))}</ul>
        </> : <Empty>Nobody is waiting. Tell people in your hostel to open My hostel and ask to join.</Empty>}
      </Section>
      <Section title={open.length ? `Issues (${open.length})` : "Issues"}>
        {open.length ? <ul className="grid gap-3">{open.map(i => (
          <li key={i.id}><details className="card p-5">
            <summary className="list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-start justify-between gap-3"><span className="font-semibold">{i.kind}, {i.place}</span><span className={`tag ${i.status === "working" ? "tag-marker" : ""}`}>{h.ISSUE_STATUS[i.status]}</span></span>
              <span className="mt-1.5 block whitespace-pre-line wrap-anywhere">{i.text}</span>
              <span className="hint mt-1.5 block">{i.reporter}, {longDate(utcToIST(i.created_at))}{i.votes > 0 && `. ${plural(i.votes, "more person", "more people")}`}</span>
              <span className="link mt-2 inline-flex min-h-11 items-center">Answer</span>
            </summary>
            <ActionForm action={answer} className="mt-2 grid gap-4 border-t border-line pt-4">
              <input type="hidden" name="id" value={i.id} />
              <fieldset><legend className="label">How far is it?</legend><div className="flex flex-wrap gap-2">{Object.entries(h.ISSUE_STATUS).map(([s, text]) => <label key={s} className="chip bg-wash"><input type="radio" name="status" value={s} defaultChecked={s === i.status} className="sr-only" />{text}</label>)}</div></fieldset>
              <Field label="Reply (optional)" name="reply" maxLength={300} defaultValue={i.reply} ideas={["Told the warden", "The electrician comes tomorrow", "Fixed today"]} />
              <Submit className="sm:justify-self-start">Save and tell them</Submit>
            </ActionForm>
            <ActionForm action={removeIssue} className="mt-3"><input type="hidden" name="id" value={i.id} /><Submit className="btn-danger btn-small" confirm="Remove this issue? Use this only for abuse or a mistake.">Remove</Submit></ActionForm>
          </details></li>
        ))}</ul> : <Empty>No open issues.</Empty>}
      </Section>
      <Section title="More to do"><ul className="rows">
        <li><Link className="font-semibold hover:underline" href={`/notices/new?as=hostel:${x.id}`}>Post a notice to the hostel</Link></li>
        <li><Link className="font-semibold hover:underline" href={`/hostel/menu?h=${x.slug}`}>Mess menu and ratings</Link></li>
        <li><Link className="font-semibold hover:underline" href={`/council/roles/${encodeURIComponent(`mess_member:${x.id}`)}`}>Choose the mess members</Link></li>
        <li><details><Summary>People who live here ({living.length})</Summary>
          <p className="hint mt-1">Only you see this list. Never share it.</p>
          <ul className="mt-2 divide-y divide-line">{living.map(p => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3"><Avatar id={p.id} name={p.name} size={44} />
              <div className="min-w-0 flex-1"><p className="font-semibold">{p.name}</p><p className="hint">{whoLine(p)}{p.until && `. Till ${longDate(p.until)}`}</p></div>
              {p.id !== me && <ActionForm action={remove}><input type="hidden" name="person" value={p.id} /><Submit className="btn-danger btn-small" confirm={`Remove ${p.name} from ${x.name}? They are told, and the chat closes for them.`}>Remove</Submit></ActionForm>}</li>
          ))}</ul>
        </details></li>
        <li><details><Summary>Edit the public hostel page</Summary>
          <ActionForm action={facts} className="mt-4 grid gap-5 pb-2"><input type="hidden" name="id" value={x.id} />
            <Area label="About the hostel" name="about" maxLength={800} rows={3} defaultValue={x.about} hint="Everyone can read this, even without signing in." />
            <Area label="Rules and timings" name="rules" maxLength={1500} rows={4} defaultValue={x.rules} hint="Write only what the warden has confirmed." />
            <Submit className="sm:justify-self-start">Save page</Submit></ActionForm>
        </details></li>
      </ul></Section>
    </Page>
  );
}
