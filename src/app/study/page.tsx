import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { BranchOptions } from "@/components/branches";
import { Thing } from "@/components/club";
import { Choice, SearchBox, SendOnChange } from "@/components/form";
import { ThingSwatch, tone } from "@/components/hub";
import { Icon } from "@/components/icons";
import { Chevron, Empty, Page, RowLink } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasClass } from "@/lib/class";
import { inExams, lastTest } from "@/lib/exam";
import { plural } from "@/lib/format";
import { EXAM_TYPES, semestersOf } from "@/lib/options";
import { isVerified } from "@/lib/permissions";
import { examYears, findPapers, MAX_SHOWN, MAX_SUBJECT, readFilters, subjectsWithPapers, wantedPapers } from "@/lib/study";
import { PaperSheet } from "./paper-sheet";
import { ExamSwitch } from "./exam-switch";
import { SubjectList } from "./subject-list";

export const metadata: Metadata = { title: "Question papers" };

export default async function Study({ searchParams }: PageProps<"/study">) {
  const v = await getViewer(), db = getDb();
  const f = readFilters(await searchParams, v);
  const papers = findPapers(db, v, f), member = isVerified(v), subjects = subjectsWithPapers(db, f.branch, f.semester);
  const filtered = !!(f.q || f.branch || f.semester || f.exam_type || f.year), student = v?.user.kind === "student";
  const clear = f.saved ? "/study?saved=1" : "/study?branch=", add = f.branch ? `/study/upload?${new URLSearchParams({ branch: f.branch, semester: String(f.semester ?? "") })}` : "/study/upload";
  const now = { branch: f.branch ?? "", semester: String(f.semester ?? ""), q: f.q, exam_type: f.exam_type ?? "", year: String(f.year ?? ""), saved: f.saved ?? "" };
  const sat = wantedPapers(db, v).filter(w => w.sat && !w.mine).length, place = [f.branch, f.semester && `semester ${f.semester}`].filter(Boolean).join(", ");
  return (
    <Page plain title="Study"
      intro={member ? undefined : v ? "You can see the list now. Papers open once the council confirms your account."
        : <>Anyone can see this list. To open a paper you need a confirmed account. <Link className="link" href="/signin">Sign in</Link></>}>
      <nav aria-label="Papers to show" className="segments mb-4">
        {student && <Link href="/study" aria-current={f.mine ? "page" : undefined}>My semester</Link>}
        <Link href="/study?branch=" aria-current={!filtered && !f.saved ? "page" : undefined}>All papers</Link>
        {member && <Link href="/study?saved=1" aria-current={f.saved ? "page" : undefined}>Saved</Link>}
      </nav>
      <details className="card group mb-7 open:pb-5" open={filtered && !f.mine}>
        <summary className="flex min-h-14 list-none items-center justify-between px-5 font-semibold [&::-webkit-details-marker]:hidden">Find a paper<span className="group-open:rotate-45"><Icon name="plus" /></span></summary>
        <div className="grid gap-4 px-5">
          {/* The key puts the boxes back in step with the URL after a link such as "Clear filters". Choosing another course or semester drops the subject. */}
          <Form key={"a" + place} action="/study" role="search" aria-label="Question papers" className="grid gap-4">
            <SendOnChange className="grid gap-4 sm:grid-cols-2">
              <Choice label="Course" name="branch" defaultValue={f.branch ?? ""}><option value="">All courses</option><BranchOptions /></Choice>
              <Pick name="semester" label="Semester" value={f.semester} options={semestersOf(f.branch).map(s => [s, `Semester ${s}`])} />
            </SendOnChange>
            <Keep values={{ ...now, branch: "", semester: "", q: "" }} />
            {!subjects.length && <SearchBox key={f.q} name="q" label="Subject name or code" placeholder="Subject name or code" defaultValue={f.q} maxLength={MAX_SUBJECT} autoComplete="off" />}
          </Form>
          {subjects.length > 0 && <div><p className="label">Subject</p>{f.q
            ? <div className="flex items-center justify-between gap-3 rounded-inner bg-wash py-2 pr-2 pl-4"><p className="min-w-0 font-semibold wrap-anywhere">{f.q}</p><Link href={`/study?${query({ ...now, q: "" })}`} scroll={false} className="btn btn-line btn-small shrink-0">Change<span className="sr-only"> the subject</span></Link></div>
            : <SubjectList key={place} subjects={subjects} link={`/study?${query(now)}&q=`} />}</div>}
          <Form key={"b" + query(now)} action="/study" aria-label="Exam and year">
            <SendOnChange className="grid grid-cols-2 gap-3">
              <Pick name="exam_type" label="Exam" value={f.exam_type} options={EXAM_TYPES.map(t => [t, t])} />
              <Pick name="year" label="Year of exam" value={f.year} options={examYears(db).map(y => [y, String(y)])} />
            </SendOnChange>
            <Keep values={{ ...now, exam_type: "", year: "" }} />
          </Form>
        </div>
      </details>

      <div style={tone("papers")} className="tile mb-4 flex! min-h-48 flex-col justify-between gap-6 p-5 md:min-h-60 md:p-8">
        <Thing name="papers" small={false} className="absolute -right-6 -bottom-6 w-44 md:right-2 md:w-60" />
        <h2 aria-live="polite" className="relative max-w-[14ch] text-[1.75rem]! md:text-4xl!">{f.q || place || (f.saved ? "Saved papers" : "All papers")} <span className="mt-1.5 block text-base font-medium tracking-normal [font-stretch:100%]">{papers.length === MAX_SHOWN ? `First ${MAX_SHOWN} papers. Choose a subject to see the rest.` : plural(papers.length, "paper")}</span></h2>
        <div className="relative flex max-w-[60%] flex-wrap gap-2">{filtered && !f.mine && papers.length > 0 && <Link className="btn btn-line btn-small" href={clear}>Clear filters</Link>}<Link href={add} className="btn btn-small">Add a paper</Link></div>
      </div>

      {member && <ul className="rows mb-8"><RowLink href={`/study/wanted${place ? `?${query({ ...now, exam_type: "", year: "", saved: "" })}` : ""}`} title="Papers wanted" picture={<ThingSwatch thing="papers" />}
        note={sat ? `You may have ${plural(sat, "paper")} that juniors need` : "Ask for one that is missing"} />
        {hasClass(v) && <li><details id="exam" className="group scroll-mt-28"><summary className="-mx-4.5 -my-3.5 flex min-h-15 list-none items-center gap-3.5 px-4.5 py-3.5 [&::-webkit-details-marker]:hidden"><ThingSwatch thing="class" /><span className="min-w-0 flex-1"><b className="block font-semibold">Exam mode</b><span className="hint block">{inExams(v) ? "On" : "Only tests, papers and your class on Home"}</span></span><Chevron /></summary>
          <div className="pt-5 pb-3"><ExamSwitch on={inExams(v) ? v.user.exam_until : ""} last={lastTest(db, v)} /></div></details></li>}</ul>}

      {[...Map.groupBy(papers, p => p.subject)].map(([subject, list]) => (
        <section key={subject} className="mb-7">
          <h3 className="mb-2 px-1">{subject}</h3>
          <ul className="rows">{list.map(p => <PaperSheet key={p.id} p={p} member={member} place={!(f.branch && f.semester)} />)}</ul>
        </section>
      ))}

      {papers.length === 0 && (
        <Empty action={<div className="flex flex-wrap gap-3">
          {(filtered || f.saved) && <Link className="btn" href={filtered ? clear : "/study"}>{f.mine ? "See all papers" : filtered ? "Clear filters" : "See all papers"}</Link>}
          {!f.saved && <Link className="btn btn-line" href={add}>Add a paper</Link>}
        </div>}>
          {f.saved && !filtered ? "You have not saved any papers. Press Save next to a paper and it will be kept here."
            : f.saved ? "None of your saved papers match these filters."
            : f.mine ? `Nobody has added a paper for ${place} yet. If you have one, add it for your class.` : filtered ? "No papers match yet. Try fewer filters. If you have this paper, add it for others." : "There are no papers yet. If you have one, add it for others."}
        </Empty>
      )}
    </Page>
  );
}

const query = (values: Record<string, string>) => new URLSearchParams(Object.entries(values).filter(([, x]) => x)).toString();
/** Sends the other filters along with a form. */
const Keep = ({ values }: { values: Record<string, string> }) => Object.entries(values).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />);
function Pick({ name, label, value, options }: { name: string; label: string; value?: string | number; options: (readonly [string | number, string])[] }) {
  return <Choice label={label} name={name} defaultValue={value ?? ""}><option value="">Any</option>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</Choice>;
}
