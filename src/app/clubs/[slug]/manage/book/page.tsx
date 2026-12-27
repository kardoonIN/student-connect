import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/form";
import { Icon } from "@/components/icons";
import { Chevron, Empty, NoAccess, Page, Section } from "@/components/ui";
import { book, MONTHS, SESSION, type Entry } from "@/lib/book";
import { longDate, todayIST, utcToIST } from "@/lib/format";
import { canReadBook, canWriteBook } from "@/lib/permissions";
import { begin, tear, tick } from "../actions";
import { desk } from "../load";
import { EntryForm } from "./entry-form";

export const metadata: Metadata = { title: "Handover book" };

/** What the club has learnt, kept with the club when its coordinators change. */
export default async function Book({ params }: PageProps<"/clubs/[slug]/manage/book">) {
  const { v, db, club } = await desk(params);
  if (!canReadBook(v, club.id)) return <NoAccess>Only the team of {club.name} can open its handover book.</NoAccess>;
  const list = book(db, v, club.id), edits = canWriteBook(v, club.id), month = Number(todayIST().slice(5, 7)), at = SESSION.indexOf(month);
  const plan = list.filter(e => e.kind === "plan"), now = plan.filter(e => e.month === month), others = [...SESSION.slice(at + 1), ...SESSION.slice(0, at)].map(m => ({ m, jobs: plan.filter(e => e.month === m) })).filter(x => x.jobs.length);
  const rows = (of: Entry[]) => <ul className="rows">{of.map(e => <Row key={e.id} e={e} edits={edits} />)}</ul>;
  const know = list.filter(e => e.kind === "know"), ask = list.filter(e => e.kind === "ask");
  return (
    <Page mark={club} title="Handover book" intro="How the club runs, written by the people who ran it. It stays with the club when the coordinators change. Only the club's team can read it.">
      {edits && <details className="group mb-10"><summary className="btn list-none [&::-webkit-details-marker]:hidden"><Icon name="plus" size={20} />Add to the book</summary><div className="card mt-4 p-5 md:p-7"><EntryForm club={club.id} month={month} /></div></details>}
      {plan.length ? <>
        <Section title={`Now, in ${MONTHS[month - 1]}`}>{now.length ? rows(now) : <Empty>Nothing is planned for this month.</Empty>}</Section>
        {others.length > 0 && <Section title="The rest of the year"><div className="grid gap-5">{others.map(x => <section key={x.m}><h3 className="mb-2 px-1">{MONTHS[x.m - 1]}</h3>{rows(x.jobs)}</section>)}</div></Section>}
      </> : <Section title="Plan of the year"><Empty action={edits && <ActionForm action={begin}><input type="hidden" name="club" value={club.id} /><Submit>Start with a ready plan</Submit></ActionForm>}>
        {edits ? "Nine jobs that most clubs have in a year. They are only ideas: change the month, the words, or take them out." : "The coordinators have not written a plan yet."}</Empty></Section>}
      <Section title="Good to know">{know.length ? rows(know) : <Empty>What should the next team not have to find out alone? How you get the hall, what the sound system needs, what went wrong last time.</Empty>}</Section>
      <Section title="Who to ask">{ask.length ? rows(ask) : <Empty>The posts and offices that help, such as who gives permission for the hall. No phone numbers.</Empty>}</Section>
    </Page>
  );
}

function Row({ e, edits }: { e: Entry; edits: boolean }) {
  const text = <span className="min-w-0 flex-1"><span className={`block font-semibold wrap-anywhere ${e.done ? "text-soft line-through decoration-1" : ""}`}>{e.title}{!!e.done && <span className="sr-only"> (done)</span>}</span></span>;
  return (
    <li className="flex items-start gap-3">
      {e.kind === "plan" && <ActionForm action={tick} quiet className="-my-1.5 -ml-1.5 shrink-0"><input type="hidden" name="id" value={e.id} />
        <button name="on" value={e.done ? "0" : "1"} aria-label={`${e.done ? "Open again" : "Mark as done"}: ${e.title}`} className="group/tick grid size-11 place-items-center"><span className={`grid size-7 place-items-center rounded-full border-2 transition-[scale,background-color] duration-300 ease-spring group-active/tick:scale-80 ${e.done ? "border-good bg-good text-canvas" : "border-field"}`}>{!!e.done && <Icon name="check" size={18} />}</span></button></ActionForm>}
      {e.body || edits ? <details className="group min-w-0 flex-1"><summary className="flex min-h-11 list-none items-center gap-3 [&::-webkit-details-marker]:hidden">{text}<Chevron /></summary>
        {e.body && <p className="mt-1.5 max-w-prose whitespace-pre-line wrap-anywhere">{e.body}</p>}
        <p className="hint mt-1.5">{e.by && `${e.by}, `}{longDate(utcToIST(e.updated_at))}</p>
        {edits && <details className="mt-1"><summary className="link min-h-11 list-none content-center [&::-webkit-details-marker]:hidden">Change</summary><div className="mt-3 mb-2"><EntryForm club={e.club_id} e={e} /></div>
          <ActionForm action={tear}><input type="hidden" name="id" value={e.id} /><Submit className="btn-danger btn-small" confirm={`Remove "${e.title}" from the book?`}>Remove</Submit></ActionForm></details>}
      </details> : <span className="flex min-h-8 flex-1 items-center">{text}</span>}
    </li>
  );
}
