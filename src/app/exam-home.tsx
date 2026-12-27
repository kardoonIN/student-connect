import Link from "next/link";
import { ClubSwatch, Thing } from "@/components/club";
import { DayLeaf } from "@/components/event-list";
import { ActionForm, Submit } from "@/components/form";
import { ThingSwatch, tone } from "@/components/hub";
import { Empty, RowLink, Section } from "@/components/ui";
import type { ClassItem, DB } from "@/lib/db";
import { examDesk, examOffer } from "@/lib/exam";
import { clock, inDays, longDate, plural, shortDate } from "@/lib/format";
import type { Todo } from "@/lib/home";
import type { Viewer } from "@/lib/permissions";
import { exam } from "./study/actions";
import { PaperSheet } from "./study/paper-sheet";

const at = (i: ClassItem) => (i.due_time ? `, ${clock(`${i.due_on}T${i.due_time}`)}` : "");

/** Shown on Home when a test of the class is near. "Not now" puts it away for this round of tests. */
export function ExamOffer({ db, v }: { db: DB; v: Viewer }) {
  const offer = examOffer(db, v);
  if (!offer) return null;
  return (
    <section style={tone("class")} className="tile mb-8 p-5 md:p-7">
      <Thing name="class" className="absolute top-4 right-4 size-20 md:right-7 md:size-28" />
      <div className="relative"><h2 className="max-w-[70%] text-2xl/7! wrap-anywhere">{offer.test.kind} {inDays(offer.test.due_on).toLowerCase()}</h2>
        <p className="mt-1.5 max-w-[min(46ch,70%)]">Exam mode keeps only dates, papers and your class chat on Home until {shortDate(offer.until)}.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionForm quiet action={exam}><Submit name="set" value="on" className="btn-small">Turn it on</Submit></ActionForm>
          <ActionForm quiet action={exam}><Submit name="set" value="no" className="btn-line btn-small">Not now</Submit></ActionForm>
        </div></div>
    </section>
  );
}

/** Home in exam mode. Nothing here competes with the next test. */
export function ExamHome({ db, v, todo }: { db: DB; v: Viewer; todo: Todo[] }) {
  const { dates: [next, ...later], until, papers, missing, chat } = examDesk(db, v), shown = papers.slice(0, 4), wanted = `/study/wanted?${new URLSearchParams({ branch: v.user.branch })}`;
  return (
    <div className="grid items-start gap-x-10 lg:grid-cols-2">
      <div>
        <section aria-labelledby="next-test" style={tone("class")} className="tile mb-4 min-h-60 p-5 md:p-7">
          <Thing name="class" small={false} className="absolute -right-4 -bottom-5 w-40 md:w-52" />
          {next ? <>
            <h2 id="next-test" className="relative max-w-[80%] text-xl/6! wrap-anywhere">{next.kind}: {next.title}</h2>
            <p className="display relative mt-3 text-[2.75rem]/[1] font-bold tracking-[-.025em] md:text-6xl">{inDays(next.due_on)}</p>
            <p className="relative mt-3 max-w-[60%]">{longDate(next.due_on)}{at(next)}</p>{next.note && <p className="relative mt-2 max-w-[60%] whitespace-pre-line wrap-anywhere">{next.note}</p>}
          </> : <><h2 id="next-test" className="relative max-w-[14ch] text-3xl/9!">No more dates from your class</h2><p className="relative mt-3 max-w-[60%]">Check the institute&apos;s notice too.</p></>}
        </section>
        {later.length > 0 && <ol className="rows mb-4">{later.slice(0, 6).map(i => (
          <li key={i.id} className="flex items-center gap-3.5"><DayLeaf day={i.due_on} /><div className="min-w-0 flex-1"><h3 className="wrap-anywhere">{i.kind}: {i.title}</h3><p className="hint">{inDays(i.due_on)}{at(i)}</p></div></li>))}</ol>}
        <ul className="rows mb-10">
          {chat && <RowLink href={`/chat/${chat.slug}`} title="Class chat" picture={<ThingSwatch thing="chat" />} note={chat.unread ? plural(chat.unread, "new message") : "Ask your class"} />}
          <RowLink href="/class" title="All class dates" picture={<ThingSwatch thing="class" />} note="With notes and the last two weeks" />
        </ul>
      </div>
      <div>
        <Section title="Papers to practise" more={<Link className="link" href="/study">All papers</Link>}>
          {shown.length ? shown.map(([subject, list]) => <div key={subject} className="mb-5"><h3 className="mb-2 px-1">{subject}</h3><ul className="rows">{list.slice(0, 3).map(p => <PaperSheet key={p.id} p={p} member place={false} />)}</ul></div>)
            : <Empty action={<Link href={wanted} className="btn btn-line">Ask for a paper</Link>}>Nobody has added a paper for your semester yet.</Empty>}
          {shown.length > 0 && missing.length > 0 && <p className="px-1">No paper yet for {missing.slice(0, 3).join(", ")}. <Link href={wanted} className="link">Ask seniors for one</Link></p>}
        </Section>
        {todo.length > 0 && <details className="card group mb-4"><summary className="flex min-h-14 list-none items-center px-5 font-semibold [&::-webkit-details-marker]:hidden">{plural(todo.length, "other thing waits", "other things wait")} for you</summary>
          <ul className="grid gap-1 px-5 pb-4">{todo.map(t => <li key={t.text} className="flex items-center gap-3 py-1.5">{t.club && <ClubSwatch club={t.club} size={40} />}<span className="min-w-0"><Link href={t.href} className="link">{t.text}</Link>{t.detail && <span className="hint block">{t.detail}</span>}</span></li>)}</ul></details>}
        <ActionForm action={exam} className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4"><p>Exam mode is on until <b>{shortDate(until)}</b>.</p><Submit name="set" value="off" className="btn-line btn-small">Turn off</Submit></ActionForm>
      </div>
    </div>
  );
}
