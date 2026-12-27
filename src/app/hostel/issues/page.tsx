import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { longDate, utcToIST } from "@/lib/format";
import { COMPLAINTS, hasSecretary, ISSUE_KINDS, ISSUE_STATUS, issues, myStay, type IssueRow } from "@/lib/hostel";
import { removeIssue, report, same } from "../actions";

export const metadata: Metadata = { title: "Hostel issues" };

export default async function Issues() {
  const v = await requireViewer(), db = getDb(), stay = myStay(db, v);
  if (stay?.status !== "in") return <NoAccess>Hostel issues are only for people who live there. <Link href="/hostel" className="link">Join your hostel</Link> first.</NoAccess>;
  const all = issues(db, v, stay.hostel.id), open = all.filter(i => i.status !== "done"), done = all.filter(i => i.status === "done");
  return (
    <Page title="Issues" intro={`What needs fixing in ${stay.hostel.name}. Your secretary sees each one.`}>
      <details className="group/new mb-8" open={!open.length}>
        <summary className="btn list-none [&::-webkit-details-marker]:hidden group-open/new:hidden">Report an issue</summary>
        <ActionForm action={report} reset draft="hostel-issue" className="grid gap-6">
          <fieldset><legend className="label">What is it about?</legend>
            <div className="flex flex-wrap gap-2">{ISSUE_KINDS.map(k => <label key={k} className="chip bg-wash"><input type="radio" name="kind" value={k} required className="sr-only" />{k}</label>)}</div>
          </fieldset>
          <Field label="Where is it?" name="place" required maxLength={60} ideas={["Ground floor", "First floor", "Second floor washroom", "Mess hall", "Common room"]} hint="Everyone in the hostel reads this, so leave out room numbers." />
          <Area label="What is wrong?" name="text" required maxLength={400} rows={3} />
          <Submit className="sm:justify-self-start">Send to the secretary</Submit>
          {!hasSecretary(db, stay.hostel.id) && <p>This hostel has no secretary on Student Connect right now, so other residents see this but nobody can answer. For something serious, use the <a className="link" href={COMPLAINTS} target="_blank" rel="noreferrer">institute&apos;s complaint system</a>.</p>}
        </ActionForm>
      </details>
      <Section title="Open">{open.length ? <ul className="grid gap-3">{open.map(i => <Issue key={i.id} i={i} />)}</ul> : <Empty>Nothing is reported right now.</Empty>}</Section>
      {done.length > 0 && <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Done in the last month ({done.length})</summary><ul className="mt-2 grid gap-3">{done.map(i => <Issue key={i.id} i={i} />)}</ul></details>}
    </Page>
  );
}

function Issue({ i }: { i: IssueRow }) {
  return (
    <li className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <h3>{i.kind}, {i.place}</h3>
        <span className={`tag ${i.status === "done" ? "tag-good" : i.status === "working" ? "tag-marker" : ""}`}>{ISSUE_STATUS[i.status]}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-line wrap-anywhere">{i.text}</p>
      {i.reply && <p className="mt-3 rounded-inner bg-wash px-4 py-3"><b>Secretary:</b> {i.reply}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="hint">{longDate(utcToIST(i.created_at))}{i.mine ? ". Reported by you" : ""}{i.votes > 0 && `. ${i.votes} more ${i.votes === 1 ? "has" : "have"} this problem`}</p>
        {i.mine ? <ActionForm action={removeIssue}><input type="hidden" name="id" value={i.id} /><Submit className="btn-danger btn-small" confirm="Remove this issue?">Remove</Submit></ActionForm>
          : i.status !== "done" && <ActionForm action={same} quiet><input type="hidden" name="id" value={i.id} /><Submit className={`btn-small ${i.voted ? "" : "btn-line"}`} aria-pressed={!!i.voted}>Me too<span className="sr-only">, {i.kind}, {i.place}</span></Submit></ActionForm>}
      </div>
    </li>
  );
}
