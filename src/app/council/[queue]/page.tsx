import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { Area, SearchBox, Submit } from "@/components/form";
import { Empty, NoAccess, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { clashes } from "@/lib/clashes";
import * as council from "@/lib/council";
import { getDb, type DB } from "@/lib/db";
import { clock, fileSize, longDate, plural, utcToIST, whoLine, yearName } from "@/lib/format";
import { openFlags } from "@/lib/flags";
import { openCorrections, openWomenAsks } from "@/lib/people";
import { canDecideClub, canDecideEvent, canReviewPaper, canSuspend, isCouncil, isHead, isWing, WINGS, type Viewer } from "@/lib/permissions";
import { paperName } from "@/lib/study";
import { clearTwoStep, decideAccount, decideDetail, decideEvent, decideFlagged, decideMessage, decideNewClub, decidePaper, decideWoman, setSuspended } from "../actions";
import { Do, Queue } from "../queue";
import { ResetLink } from "../reset-link";

type Props = { db: DB; v: Viewer; who: string };
type View = { title: string; intro?: string; head?: boolean; body: (p: Props) => ReactNode };
const VIEWS: Record<string, View> = {
  people: { title: "Accounts to confirm", intro: "Check that each person belongs to the college.", body: Accounts },
  events: { title: "Events to approve", body: Events },
  papers: { title: "Papers to check", intro: "Open each file. Check that it can be read, matches its details, and that the exam is over.", body: Papers },
  reports: { title: "Reports", body: Reports },
  clubs: { title: "New clubs", body: Clubs },
  details: { title: "Name, branch and year", intro: "Check these with the person's college ID. Their class and branch chats change with it.", body: Details },
  women: { title: "Women-only plans", intro: "These people ask to see and join women-only plans. Speak to them before you confirm.", body: Women },
  help: { title: "Help or suspend someone", head: true, body: Help },
  record: { title: "Activity log", intro: "The latest 100 decisions and changes. Nobody can edit this list.", head: true, body: Log },
};
const viewOf = (key: string) => (Object.hasOwn(VIEWS, key) ? VIEWS[key] : undefined);

export async function generateMetadata({ params }: PageProps<"/council/[queue]">): Promise<Metadata> {
  return { title: viewOf((await params).queue)?.title ?? "Council" };
}

export default async function CouncilQueue({ params, searchParams }: PageProps<"/council/[queue]">) {
  const v = await getViewer(), key = (await params).queue, view = viewOf(key), { who } = await searchParams;
  if (!v || !isCouncil(v)) return <NoAccess>This page is for the General Secretaries, Joint Secretaries and the platform admin.</NoAccess>;
  if (!view) notFound();
  if (view.head && !isHead(v)) return <NoAccess>Only a General Secretary or the platform admin can open this.</NoAccess>;
  return (
    <Page wide title={view.title} intro={view.intro}>
      <Queue key={key}><view.body db={getDb()} v={v} who={typeof who === "string" ? who.trim().slice(0, 80) : ""} /></Queue>
    </Page>
  );
}

const Cards = ({ children }: { children: ReactNode }) => <ul className="grid items-start gap-3 md:grid-cols-2 md:gap-4">{children}</ul>;
const Clear = ({ children }: { children: ReactNode }) => <Empty>{children}</Empty>;
/** Things that wait, but for someone else. Says who that is. */
const Elsewhere = ({ lines }: { lines: string[] }) => lines.length ? <div className="mt-8 grid max-w-prose gap-2 text-soft"><h2 className="text-ink">Waiting for others</h2>{lines.map(l => <p key={l}>{l}</p>)}</div> : null;

/** Two choices. The second one opens a box for the reason first. */
function Decide({ action, id, edits, shares, yes, no, about, thing = about }: { action: typeof decideEvent; id: number; edits?: number; /** An approved event with the same hall and time. Approving then needs a second yes. */ shares?: string; yes: string; no: string; about: string; thing?: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-start gap-2">
      <Do action={action} id={id} edits={edits}>{shares && <input type="hidden" name="anyway" value="1" />}<Submit name="decision" value="yes" className="btn-small" confirm={shares && `Approve both for the same venue? ${shares} is already there at that time.`}>{yes}<span className="sr-only"> {thing}</span></Submit></Do>
      <WithReason action={action} id={id} edits={edits} label={no} about={about} name="decision" value="no" />
    </div>
  );
}
function WithReason({ action, id, edits, label, about, name, value }: { action: typeof decideEvent; id: number; edits?: number; label: string; about: string; name: string; value: string }) {
  return (
    <details className="open:basis-full">
      <summary className="btn btn-line btn-small">{label}<span className="sr-only"> {about}</span></summary>
      <Do action={action} id={id} edits={edits} className="mt-3 grid max-w-md gap-3">
        <Area label="Reason" name="note" hint={`${about} will see this.`} required maxLength={500} rows={3} />
        <Submit name={name} value={value} className="btn-danger justify-self-start">{label}</Submit>
      </Do>
    </details>
  );
}
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex gap-2"><dt className="w-20 shrink-0 text-soft">{label}</dt><dd className="min-w-0 break-words">{children}</dd></div>;
const NotYou = ({ children }: { children: ReactNode }) => <p className="mt-3 font-semibold text-soft">{children}</p>;

function Accounts({ db, v }: Props) {
  const people = council.waitingPeople(db, v);
  if (!people.length) return <Clear>Every account is checked. New ones will show here.</Clear>;
  return (
    <Cards>{people.map(p => (
      <li className="card p-5" key={p.id}>
        <div className="flex items-center gap-3.5"><Avatar id={p.id} name={p.name} size={52} /><div className="min-w-0"><h2 className="text-lg/6">{p.name}</h2><p>{whoLine(p)}</p></div></div>
        <p className="mt-3 break-all">{p.email}</p>
        <p>{p.phone ? <a href={`tel:${p.phone}`} className="link">{p.phone}</a> : "No phone number, joined before it was asked"}</p>
        {p.proof && <p className="mt-2 rounded-inner bg-wash px-4 py-3 wrap-anywhere">{p.proof}</p>}
        <p className="hint">Joined {longDate(utcToIST(p.created_at))}</p>
        {p.id === v.user.id ? <NotYou>This is you. Someone else has to confirm your account.</NotYou> : <Decide action={decideAccount} id={p.id} yes="Confirm" no="Reject" about={p.name} />}
      </li>
    ))}</Cards>
  );
}

function Help({ db, v, who }: Props) {
  const found = council.findPeople(db, v, who);
  return (
    <>
      <Form action="/council/help" role="search" className="mb-6 max-w-md"><SearchBox label="Find a person by name" placeholder="Find a person by name" name="who" defaultValue={who} minLength={2} required autoComplete="off" /></Form>
      {!who ? <Empty>Find the person first. You can give them a new password link, or suspend their account.</Empty> : found.length ? <Cards>{found.map(p => (
        <li className="card p-5" key={p.id}>
          <h2 className="text-lg/6">{p.name} {!!p.suspended && <span className="tag tag-alert ml-1">Suspended</span>}</h2>
          <p className="hint">{whoLine(p)}</p>
          {canSuspend(v, p.id, council.inCouncil(db, p.id))
            ? <div className="mt-3 flex flex-wrap items-start gap-2"><WithReason key={p.suspended} action={setSuspended} id={p.id} label={p.suspended ? "Restore" : "Suspend"} about={p.name} name="suspend" value={p.suspended ? "0" : "1"} />{!p.suspended && <ResetLink id={p.id} name={p.name} />}
              {!!p.two_step && !p.suspended && <Do action={clearTwoStep} id={p.id}><Submit className="btn-line btn-small" confirm={`Have you checked that this is really ${p.name}, for example with their college ID? They will be signed out.`}>Lost phone<span className="sr-only">: turn off two-step sign-in for {p.name}</span></Submit></Do>}</div>
            : <NotYou>{p.id === v.user.id ? "This is you." : "Only a platform admin can do this."}</NotYou>}
        </li>
      ))}</Cards> : <Empty>No confirmed person has “{who}” in their name. Check the spelling or try only the first name.</Empty>}
    </>
  );
}

function Details({ db, v }: Props) {
  const asks = openCorrections(db, v);
  if (!asks.length) return <Clear>No requests are waiting. When someone says their name, branch or year is wrong, it will show here.</Clear>;
  return (
    <Cards>{asks.map(p => (
      <li className="card p-5" key={p.change_id}>
        <div className="flex items-center gap-3.5"><Avatar id={p.id} name={p.name} size={52} /><h2 className="text-lg/6">{p.name}</h2></div>
        <dl className="mt-3"><Fact label="Now">{whoLine(p)}</Fact><Fact label="Asks for"><b>{[p.to_name !== p.name && p.to_name, p.to_year && yearName(p.to_year), p.to_branch].filter(Boolean).join(", ")}</b></Fact><Fact label="Reason">{p.reason}</Fact></dl>
        <Do action={decideDetail} id={p.change_id} className="mt-4 flex flex-wrap gap-2">
          <Submit name="decision" value="yes" className="btn-small">Make the change<span className="sr-only"> for {p.name}</span></Submit>
          <Submit name="decision" value="no" className="btn-small btn-line">Decline<span className="sr-only"> the change for {p.name}</span></Submit>
        </Do>
      </li>
    ))}</Cards>
  );
}

function Women({ db, v }: Props) {
  const asks = openWomenAsks(db, v);
  if (!asks.length) return <Clear>No requests are waiting. New ones will show here.</Clear>;
  return (
    <Cards>{asks.map(p => (
      <li className="card p-5" key={p.id}>
        <div className="flex items-center gap-3.5"><Avatar id={p.id} name={p.name} size={52} /><div className="min-w-0"><h2 className="text-lg/6">{p.name}</h2><p>{whoLine(p)}</p></div></div>
        <Do action={decideWoman} id={p.id} className="mt-4 flex flex-wrap gap-2">
          <Submit name="decision" value="yes" className="btn-small">Confirm<span className="sr-only"> {p.name}</span></Submit>
          <Submit name="decision" value="no" className="btn-small btn-line">Decline<span className="sr-only"> {p.name}</span></Submit>
        </Do>
      </li>
    ))}</Cards>
  );
}

function Events({ db, v }: Props) {
  const all = council.pendingEvents(db, v), events = all.filter(e => canDecideEvent(v, e));
  const others = council.elsewhere(db, v, all.filter(e => !canDecideEvent(v, e)).map(e => ({ wing: e.wing, by: e.changed_by === v.user.id ? e.changed_by : e.created_by, name: e.title })));
  return (
    <>
      {events.length ? <Cards>{events.map(e => (
        <li className="card p-5" key={e.id}>
          <h2 className="text-lg/6">{e.title}</h2>
          {e.changed && <p className="mt-2 mb-3 rounded-inner bg-wash px-4 py-3"><b>This is a change to a public event.</b> New: {e.changed.join(", ")}. <Link href={`/events/${e.id}`} className="link">See what people see now</Link></p>}
          <dl className="mt-1">
            <Fact label="Date">{longDate(e.starts_at)}</Fact>
            <Fact label="Time">{clock(e.starts_at)} to {e.ends_at.slice(0, 10) !== e.starts_at.slice(0, 10) && `${longDate(e.ends_at)}, `}{clock(e.ends_at)}</Fact>
            <Fact label="Venue">{e.venue}</Fact>
            <Fact label="By">{e.club ?? "Student council"}, sent by {e.sender}</Fact>
            {isWing(e.wing) && <Fact label="Wing">{WINGS[e.wing]}</Fact>}
          </dl>
          {e.about && <p className="mt-2 whitespace-pre-line">{e.about}</p>}
          {clashes(db, v, e, e.id).map(c => (
            <p key={c.id} className={`mt-3 rounded-inner px-4 py-3 ${c.hall ? "bg-alert/10" : "bg-wash"}`}><b className={c.hall ? "text-alert" : ""}>{c.hall ? "Same venue, same time." : "Same time, another venue."}</b> <Link href={`/events/${c.id}`} className="link">{c.title}</Link> ({c.by}) is {c.sure ? "approved" : "also waiting"} for {longDate(c.starts_at)}, {clock(c.starts_at)} to {clock(c.ends_at)}{c.venue !== e.venue && `, ${c.venue}`}.</p>
          ))}
          <Decide action={decideEvent} id={e.id} edits={e.edits} shares={clashes(db, v, e, e.id).find(c => c.hall && c.sure)?.title} yes={e.changed ? "Approve change" : "Approve"} no="Send back" about={e.sender} thing={e.title} />
        </li>
      ))}</Cards> : <Clear>No events are waiting for you. When a club sends one, it will show here.</Clear>}
      <Elsewhere lines={others} />
    </>
  );
}

function Papers({ db, v }: Props) {
  const papers = council.pendingPapers(db, v);
  if (!papers.length) return <Clear>No papers are waiting. New uploads will show here.</Clear>;
  return (
    <Cards>{papers.map(p => (
      <li className="card p-5" key={p.id}>
        <h2 className="text-lg/6">{p.subject}</h2>
        <p>{p.exam_type} {p.year}, semester {p.semester}, {p.branch}</p>
        <p className="hint">Sent by {p.uploader}. {!p.file_name && "Sample entry, no file"}</p>
        {p.file_name && <a className="link inline-flex min-h-11 items-center gap-1" href={`/api/papers/${p.id}`} target="_blank">Open the PDF<span className="sr-only"> of {paperName(p)} in a new tab</span> ({fileSize(p.size_bytes)})</a>}
        {!!p.same && <p className="mt-2 rounded-inner bg-alert/10 px-4 py-3">An approved paper with the same details is already in the list. Approve this one only if it is different.</p>}
        {canReviewPaper(v, p) ? <Decide action={decidePaper} id={p.id} yes="Approve" no="Reject" about={p.uploader} /> : <NotYou>You added this paper, so another council member has to check it.</NotYou>}
      </li>
    ))}</Cards>
  );
}

const FLAGGED = { person: "Person", team: "Team", post: "Club update", plan: "Journey or outing", listing: "Lost, found or pass it on", moment: "Moment for close people", placement: "Shared placement" };

function Reports({ db, v }: Props) {
  const reports = council.openReports(db, v), flags = openFlags(db, v);
  if (!reports.length && !flags.length) return <Clear>Nothing is reported. If someone reports a message, a person, a team or a club update, it will show here.</Clear>;
  return (
    <>
      {flags.length > 0 && (
        <section className="mb-10"><h2 className="mb-3.5">People, teams and updates</h2>
          <Cards>{flags.map(f => (
            <li className="card p-5" key={f.kind + f.target_id}>
              <h3><Link href={f.link} className="link">{f.title}</Link></h3>
              <p className="hint">{FLAGGED[f.kind]}</p>
              <p className="mt-2">{plural(f.n, "report")}: {(JSON.parse(f.reasons) as string[]).join("; ")}</p>
              {f.details && <p className="mt-2 rounded-inner bg-wash px-4 py-3 break-words whitespace-pre-line">{f.details}</p>}
              {f.kind === "person" && <p className="hint mt-2">If this person has to be suspended, a General Secretary can do it in <Link href="/council/help" className="link">Help or suspend someone</Link>.</p>}
              {f.owner_id === v.user.id ? <NotYou>This is about you, so another council member has to decide.</NotYou> : (
                <Do action={decideFlagged} id={f.target_id} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="kind" value={f.kind} />
                  <Submit name="decision" value="yes" className="btn-small btn-danger">{f.kind === "person" ? "Mark as handled" : "Take down"}</Submit>
                  <Submit name="decision" value="no" className="btn-small btn-line">Nothing wrong</Submit>
                </Do>
              )}
            </li>
          ))}</Cards>
        </section>
      )}
      {reports.length > 0 && (
        <section><h2 className="mb-3.5">Chat messages</h2>
          <p className="mb-4">You see only the reported message, not the rest of the chat.</p>
          <Cards>{reports.map(r => (
            <li className="card p-5" key={r.id}>
              <blockquote className="rounded-inner bg-wash px-4 py-3 break-words whitespace-pre-line">{r.body}</blockquote>
              <p className="mt-2">Written by <b>{r.author}</b></p>
              <p className="hint">{plural(r.n, "report")}: {(JSON.parse(r.reasons) as string[]).join("; ")}</p>
              {r.user_id === v.user.id ? <NotYou>You wrote this message, so another council member has to decide.</NotYou> : (
                <Do action={decideMessage} id={r.id} className="mt-3 flex flex-wrap gap-2">
                  <Submit name="decision" value="yes" className="btn-small btn-danger">Remove message</Submit>
                  <Submit name="decision" value="no" className="btn-small btn-line">Keep message</Submit>
                </Do>
              )}
            </li>
          ))}</Cards>
        </section>
      )}
    </>
  );
}

function Clubs({ db, v }: Props) {
  const all = council.pendingClubs(db, v), clubs = all.filter(c => canDecideClub(v, c));
  const others = council.elsewhere(db, v, all.filter(c => !canDecideClub(v, c)).map(c => ({ wing: c.wing, by: c.proposed_by, name: c.name })));
  return (
    <>
      {clubs.length ? <Cards>{clubs.map(c => (
        <li className="card p-5" key={c.id}>
          <h2 className="text-lg/6">{c.name}</h2>
          <dl className="mt-1">
            <Fact label="Type">{c.kind}</Fact>
            {isWing(c.wing) && <Fact label="Wing">{WINGS[c.wing]}</Fact>}
            <Fact label="Sent by">{c.proposer ?? "Not known"}</Fact>
            {c.tagline && <Fact label="Tagline">{c.tagline}</Fact>}
            {c.about && <Fact label="About"><span className="whitespace-pre-line">{c.about}</span></Fact>}
            {c.instagram && <Fact label="Instagram"><a className="link" href={c.instagram} target="_blank" rel="noreferrer">{c.instagram}</a></Fact>}
            {c.proposal_note && <Fact label="Message"><span className="whitespace-pre-line">{c.proposal_note}</span></Fact>}
          </dl>
          <Decide action={decideNewClub} id={c.id} yes="Approve" no="Reject" about={c.proposer ?? "The sender"} thing={c.name} />
        </li>
      ))}</Cards> : <Clear>No new clubs are waiting for you. When someone registers a club, it will show here.</Clear>}
      <Elsewhere lines={others} />
    </>
  );
}

function Log({ db, v }: Props) {
  const rows = council.auditRows(db, v);
  if (!rows.length) return <Empty>Nothing is recorded yet. Every decision and role change will show here.</Empty>;
  return (
    <ol className="rows">{rows.map(r => (
      <li key={r.id} className="grid gap-x-6 sm:grid-cols-[12rem_1fr]">
        <p className="hint">{longDate(utcToIST(r.created_at))}, {clock(utcToIST(r.created_at))}</p>
        <div className="min-w-0 break-words"><b>{r.actor ?? "System"}</b>: {r.action}, {r.target}{r.detail && <p className="hint">{r.detail}</p>}</div>
      </li>
    ))}</ol>
  );
}
