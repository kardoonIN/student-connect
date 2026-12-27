import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { BranchOptions } from "@/components/branches";
import { ActionForm, Choice, SendOnChange, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural } from "@/lib/format";
import { EXAM_TYPES, semestersOf } from "@/lib/options";
import { isVerified } from "@/lib/permissions";
import { readFilters, subjectsWithPapers, wantedPapers, type Want } from "@/lib/study";
import { wantPaper } from "../actions";
import { SubjectList } from "../subject-list";

export const metadata: Metadata = { title: "Papers wanted" };

/** `branch`, `semester` and `q` in the address are the paper someone is about to ask for. */
export default async function Wanted({ searchParams }: PageProps<"/study/wanted">) {
  const v = await getViewer(), db = getDb();
  if (!v) return <Page title="Papers wanted"><Empty action={<Link className="btn" href="/signin">Sign in</Link>}>Sign in to ask for a question paper, or to help with one.</Empty></Page>;
  if (!isVerified(v)) return <NoAccess>You can ask for papers once the council confirms your account.</NoAccess>;
  const f = readFilters(await searchParams, v), list = wantedPapers(db, v), subjects = subjectsWithPapers(db, f.branch, f.semester), subject = subjects.find(s => s.name === f.q)?.name;
  const mine = list.filter(w => w.mine), sat = list.filter(w => !w.mine && w.sat), rest = list.filter(w => !w.mine && !w.sat), here = new URLSearchParams({ branch: f.branch ?? "", semester: String(f.semester ?? "") }).toString();
  return (
    <Page title="Papers wanted" intro="Ask for a paper that is missing. People who finished that semester get an alert.">
      {sat.length > 0 && <Section title="You may have these"><Rows list={sat} /></Section>}
      <Section title="Ask for a paper">
        <div className="card grid gap-4 p-5 md:p-7">
          <Form action="/study/wanted" key={here} aria-label="Course and semester"><SendOnChange className="grid grid-cols-2 gap-3">
            <Choice label="Course" name="branch" defaultValue={f.branch ?? ""}><option value="" disabled>Choose</option><BranchOptions /></Choice>
            <Choice label="Semester" name="semester" defaultValue={f.semester ?? ""}><option value="" disabled>Choose</option>{semestersOf(f.branch).map(s => <option key={s} value={s}>{s}</option>)}</Choice>
          </SendOnChange></Form>
          <div><p className="label">Subject</p>{subject ? (
            <ActionForm key={subject} action={wantPaper} className="grid gap-4">
              <div className="flex items-center justify-between gap-3 rounded-inner bg-wash py-2 pr-2 pl-4"><p className="min-w-0 font-semibold wrap-anywhere">{subject}</p><Link href={`/study/wanted?${here}`} scroll={false} className="btn btn-line btn-small shrink-0">Change<span className="sr-only"> the subject</span></Link></div>
              <Hidden w={{ subject, branch: f.branch!, semester: f.semester! }} />
              <Choice label="Exam" name="exam_type" defaultValue=""><option value="">Any exam</option>{EXAM_TYPES.map(t => <option key={t}>{t}</option>)}</Choice>
              <Submit className="sm:justify-self-start">Ask for it</Submit>
            </ActionForm>
          ) : subjects.length ? <SubjectList key={here} subjects={subjects} link={`/study/wanted?${here}&q=`} /> : <p className="hint">Choose the course and semester first.</p>}</div>
        </div>
      </Section>
      {mine.length > 0 && <Section title="You asked for"><Rows list={mine} /></Section>}
      <Section title="Others need">{rest.length ? <Rows list={rest} /> : <Empty>Nobody else is waiting for a paper right now.</Empty>}</Section>
    </Page>
  );
}

const Hidden = ({ w }: { w: Pick<Want, "subject" | "branch" | "semester"> }) => <><input type="hidden" name="subject" value={w.subject} /><input type="hidden" name="branch" value={w.branch} /><input type="hidden" name="semester" value={w.semester} /></>;
function Rows({ list }: { list: Want[] }) {
  return (
    <ul className="rows">{list.map(w => (
      <li key={`${w.branch}${w.semester}${w.subject}${w.exam_type}`}>
        <p className="font-semibold wrap-anywhere">{w.subject}</p>
        <p className="hint">{w.exam_type || "Any exam"}. Semester {w.semester}, {w.branch}. {plural(w.people, "person needs", "people need")} it</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {!w.mine && <Link href={`/study/upload?${new URLSearchParams({ branch: w.branch, semester: String(w.semester), q: w.subject })}`} className="btn btn-small">I have it<span className="sr-only">: {w.subject}</span></Link>}
          <ActionForm action={wantPaper} quiet><Hidden w={w} /><input type="hidden" name="exam_type" value={w.exam_type} />
            <Submit name="want" value={w.mine ? "0" : "1"} className="btn-line btn-small">{w.mine ? "Take it back" : "I need it too"}<span className="sr-only">: {w.subject}</span></Submit></ActionForm>
        </div>
      </li>
    ))}</ul>
  );
}
