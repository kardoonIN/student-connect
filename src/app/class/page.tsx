import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { DayLeaf } from "@/components/event-list";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { Stage } from "@/components/hub";
import { NoticeList } from "@/components/notice-list";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { CLASS_KINDS, classDesk, classItems, classSubjects, hasClass, isMyRep } from "@/lib/class";
import { getDb, type ClassItem } from "@/lib/db";
import { clock, daysTo, inDays, longDate, todayIST, yearName } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { studio } from "@/lib/posters";
import { timeline } from "@/lib/timeline";
import { remove, save } from "./actions";

export const metadata: Metadata = { title: "My class" };

const at = (i: ClassItem) => (i.due_time ? clock(`${i.due_on}T${i.due_time}`) : "");

export default async function MyClass() {
  const v = await getViewer(), db = getDb(), alumni = v?.user.kind === "alumni";
  if (!hasClass(v)) return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="class" title="My class" line="Test and assignment dates, notices and the chat of your own class." action={!v && <Link href="/signin?next=/class" className="btn">Sign in</Link>} />
      {v && <Empty action={<Link href="/me" className="btn btn-line">Open my profile</Link>}>{!isVerified(v) ? "Your class opens after the student council confirms your account." : alumni ? "Classes are for current students." : "Add your branch and year to your profile, and your class opens here."}</Empty>}
    </div>
  );
  const today = todayIST(), items = classItems(db, v), coming = items.filter(i => i.due_on >= today), past = items.filter(i => i.due_on < today).reverse();
  const [next, ...later] = coming, { chat, reps } = classDesk(db, v), rep = isMyRep(v), subjects = rep ? classSubjects(v) : [], mine = `class:${v.user.branch}:${v.user.year}`;
  const { items: recent, next: older } = timeline(db, v, "class", { limit: 4 }), notices = recent.flatMap(i => i.notice ?? []);
  const names = reps.map(r => r.name).join(" and ");
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto max-w-2xl">
      <header className="mb-5 md:mb-8"><h1>{v.user.branch}, {yearName(v.user.year).toLowerCase()}</h1></header>

      {/* A classroom board: what comes next, written large. */}
      <section aria-labelledby="next" className="relative mb-4 overflow-hidden rounded-[1.75rem] border-[.625rem] border-[#7d5433] p-5 text-white md:p-8" style={studio("chalk")}>
        <Thing name="class" small={false} className="absolute -right-4 -bottom-4 w-32 md:w-48" />
        <h2 id="next" className="text-lg! font-semibold! text-white/85">Next up</h2>
        {next ? <>
          <p className="display mt-3 text-[2.75rem]/[1] font-bold tracking-[-.025em] md:text-6xl">{inDays(next.due_on)}</p>
          <p className="display mt-4 max-w-[80%] text-2xl/7 font-bold tracking-tight wrap-anywhere">{next.kind}: {next.title}</p>
          <p className="mt-1.5 max-w-[70%] text-lg/6">{longDate(next.due_on)}{at(next) && `, ${at(next)}`}</p>
          {next.note && <p className="mt-3 max-w-[70%] whitespace-pre-line wrap-anywhere">{next.note}</p>}
        </> : <p className="display mt-3 mb-20 max-w-[14ch] text-3xl/9 font-bold tracking-tight">{rep ? "Add the first date for your class" : "No dates on the board"}</p>}
      </section>
      <p className="hint mb-8">{names ? `${names} ${reps.length > 1 ? "keep" : "keeps"} these dates.` : "This class has no representative here yet. The student council gives that post."} Official dates come from the institute, so check its notice too.</p>

      {rep && <details className="mb-10"><summary className="btn list-none [&::-webkit-details-marker]:hidden">Add a date</summary><div className="card mt-4 p-5 md:p-7"><DateForm subjects={subjects} today={today} /></div></details>}
      {rep && next && <div className="mb-10"><Edit i={next} subjects={subjects} today={today} label={`Change ${next.kind}: ${next.title}`} /></div>}

      {later.length > 0 && <Section title="After that"><ol className="rows">{later.map(i => (
        <li key={i.id} className="flex items-start gap-3.5"><DayLeaf day={i.due_on} />
          <div className="min-w-0 flex-1"><h3 className="wrap-anywhere">{i.kind}: {i.title}</h3><p className="hint">{inDays(i.due_on)}{at(i) && `, ${at(i)}`}</p>
            {i.note && <p className="mt-1 whitespace-pre-line wrap-anywhere">{i.note}</p>}{rep && <Edit i={i} subjects={subjects} today={today} />}</div></li>
      ))}</ol></Section>}

      <Section title="Talk to your class">
        <ul className="rows">
          {chat && <li><Link href={`/chat/${chat}`} className="font-semibold hover:underline">Class chat</Link><p className="hint">Is a date wrong? Say it here, so {names || "everyone"} can see it.</p></li>}
          {rep && <li><Link href={`/notices/new?as=${mine}`} className="font-semibold hover:underline">Post a notice to the class</Link></li>}
        </ul>
        {notices.length > 0 && <div className="mt-3"><NoticeList notices={notices} />{older && <Link href="/class/updates" className="link mt-1 inline-flex min-h-11 items-center">Older notices</Link>}</div>}
      </Section>

      {past.length > 0 && <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">The last two weeks ({past.length})</summary>
        <ul className="rows mt-2">{past.map(i => <li key={i.id}><p className="font-semibold wrap-anywhere">{i.kind}: {i.title}</p><p className="hint">{longDate(i.due_on)}, {-daysTo(i.due_on)} {daysTo(i.due_on) === -1 ? "day" : "days"} ago</p></li>)}</ul></details>}
    </div></div>
  );
}

function Edit({ i, subjects, today, label = "Change or remove" }: { i: ClassItem; subjects: string[]; today: string; label?: string }) {
  return (
    <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">{label}</summary>
      <div className="mt-2 rounded-inner bg-wash p-4"><DateForm key={i.due_on + i.due_time} i={i} subjects={subjects} today={today} />
        <ActionForm action={remove} className="mt-3"><input type="hidden" name="id" value={i.id} /><Submit className="btn-danger btn-small" confirm="Remove this date? Your class is told.">Remove</Submit></ActionForm></div>
    </details>
  );
}

function DateForm({ i, subjects, today }: { i?: ClassItem; subjects: string[]; today: string }) {
  return (
    <ActionForm action={save} reset={!i} draft={i ? undefined : "class-date"} className="grid gap-5">
      {i && <input type="hidden" name="id" value={i.id} />}
      <fieldset><legend className="label">What is it?</legend><div className="flex flex-wrap gap-2">{CLASS_KINDS.map(k => (
        <label key={k} className={`chip ${i ? "" : "bg-wash"}`}><input type="radio" name="kind" value={k} required defaultChecked={i?.kind === k} className="sr-only" />{k}</label>
      ))}</div></fieldset>
      <Field label="Subject" name="title" required maxLength={80} defaultValue={i?.title} ideas={i ? undefined : subjects} />
      <div className="fields"><Field label="Date" name="due_on" type="date" required min={i && i.due_on < today ? i.due_on : today} defaultValue={i?.due_on} /><Field label="Time (optional)" name="due_time" type="time" defaultValue={i?.due_time} /></div>
      <Area label="Note (optional)" name="note" rows={2} maxLength={400} defaultValue={i?.note} hint="Units, room or what to bring." />
      <Submit className="sm:justify-self-start">{i ? "Save changes" : "Add and tell the class"}</Submit>
    </ActionForm>
  );
}
