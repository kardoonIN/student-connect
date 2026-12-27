"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { BranchOptions } from "@/components/branches";
import { Thing } from "@/components/club";
import { ActionForm, Choice, Field, Submit } from "@/components/form";
import type { Result } from "@/lib/act";
import { EXAM_TYPES, semestersOf } from "@/lib/options";
import type { Subject } from "@/college/subjects";
import { addPaper } from "../actions";
import { SubjectList } from "../subject-list";

/** The file, with its name and size once it is chosen, so a wrong one is noticed before a slow upload. */
function PdfBox({ maxBytes }: { maxBytes: number }) {
  const [file, setFile] = useState<File | null>(null);
  const problem = !file ? "" : !/\.pdf$/i.test(file.name) ? "That is not a PDF. Choose a PDF file." : file.size > maxBytes ? "That file is larger than 10 MB. Make it smaller and try again." : "";
  return (
    <div>
      <p id="file-label" className="label">PDF file</p>
      <label className={`relative flex min-h-24 items-center gap-4 rounded-inner border-2 border-dashed px-4 py-3 transition-colors duration-200 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${problem ? "border-alert" : file ? "border-good bg-good/8" : "border-field hover:bg-paper"}`}>
        <input type="file" name="file" accept="application/pdf,.pdf" required onChange={e => setFile(e.target.files?.[0] ?? null)} aria-labelledby="file-label file-name" aria-describedby="file-note file-problem" className="absolute inset-0 cursor-pointer opacity-0" />
        <Thing name="papers" className="size-14 shrink-0" />
        <span className="min-w-0"><b id="file-name" className="line-clamp-2 font-semibold wrap-anywhere">{file ? file.name : "Choose the PDF"}</b>
          <span className="hint block">{file ? `${(file.size / 1048576).toFixed(1)} MB. Tap to choose another` : <span className="hidden pointer-fine:inline">Or drop it here</span>}</span></span>
      </label>
      <p id="file-note" className="hint mt-1">One PDF, up to 10 MB. Check that every page can be read.</p>
      <p id="file-problem" role="alert" className="mt-1 font-semibold text-alert empty:hidden">{problem}</p>
    </div>
  );
}

/** `wanted` is the subject that someone asked for. `subjects` belong to the course and semester in the address, so a phone downloads only the short list it needs. */
export function UploadForm({ wanted, subjects, known, course, semester: first, thisYear, maxBytes }: { wanted?: Subject; subjects: Subject[]; known: string[]; course: string; semester: string; thisYear: number; maxBytes: number }) {
  const [same, setSame] = useState(false), [branch, setBranch] = useState(course), [semester, setSemester] = useState(first);
  const [picked, setPicked] = useState<Subject | null>(wanted ?? null), [other, setOther] = useState(false), [sent, setSent] = useState(0);
  const [loading, start] = useTransition(), router = useRouter(), change = useRef<HTMLButtonElement>(null);
  // The row that was tapped is gone, so keyboard users continue from here.
  useEffect(() => { if (picked) change.current?.focus({ preventScroll: true }); }, [picked]);

  function choose(b: string, s: string) {
    const sem = Number(s) > semestersOf(b).length ? "" : s;
    setBranch(b); setSemester(sem); setPicked(null); setOther(false);
    start(() => router.replace(`/study/upload?${new URLSearchParams({ branch: b, semester: sem })}`, { scroll: false }));
  }
  async function send(prev: Result, form: FormData): Promise<Result> {
    if (!form.get("subject")) return { error: "Choose the subject first." };
    // Checked here as well, so nobody spends mobile data on a file the server will refuse.
    if ((form.get("file") as File).size > maxBytes) return { error: "That file is larger than 10 MB. Make it smaller and try again." };
    const r = await addPaper(prev, form);
    setSame(!!r?.same);
    // The course, semester and exam stay, because people often send several papers of one exam.
    if (r?.ok) { setPicked(null); setOther(false); setSent(n => n + 1); }
    return r;
  }
  return (
    <ActionForm action={send} className="grid gap-6">
      <Choice label="Course" name="branch" value={branch} onChange={e => choose(e.target.value, semester)} required>
        <option value="" disabled>Choose</option>
        <BranchOptions />
      </Choice>
      <Choice label="Semester" name="semester" value={semester} onChange={e => choose(branch, e.target.value)} required>
        <option value="" disabled>Choose</option>
        {semestersOf(branch).map(s => <option key={s} value={s}>Semester {s}</option>)}
      </Choice>
      {other ? (
        <div>
          <Field label="Name of the subject" name="subject" known={known} required minLength={2} maxLength={120} autoComplete="off" autoFocus hint="Write the full name as it is on the paper." />
          <input type="hidden" name="other" value="on" />
          <button type="button" className="link mt-1 min-h-11" onClick={() => setOther(false)}>Choose from the list</button>
        </div>
      ) : (
        <div role="group" aria-labelledby="subject-label">
          <p id="subject-label" className="label">Subject</p>
          {picked ? (
            <div className="flex items-center justify-between gap-3 rounded-inner bg-wash py-2 pr-2 pl-4">
              <p className="min-w-0 font-semibold wrap-anywhere">{picked.name}{picked.code && <span className="hint block font-normal">{picked.code}</span>}</p>
              <button ref={change} type="button" className="btn btn-line btn-small shrink-0" onClick={() => setPicked(null)}>Change<span className="sr-only"> the subject</span></button>
              <input type="hidden" name="subject" value={picked.name} />
            </div>
          ) : loading ? <p role="status" className="hint">Getting the subjects…</p>
            : !branch || !semester ? <p className="hint">Choose the course and semester first.</p>
            : <>
              <SubjectList key={branch + semester} subjects={subjects} onPick={setPicked} />
              <button type="button" className="link mt-1 min-h-11" onClick={() => setOther(true)}>My subject is not in the list</button>
            </>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        <Choice label="Exam" name="exam_type" defaultValue="" required>
          <option value="" disabled>Choose</option>
          {EXAM_TYPES.map(t => <option key={t}>{t}</option>)}
        </Choice>
        <Choice label="Year of exam" name="year" defaultValue="" required>
          <option value="" disabled>Choose</option>
          {Array.from({ length: thisYear - 1983 }, (_, i) => <option key={i}>{thisYear - i}</option>)}
        </Choice>
      </div>
      <PdfBox key={`file${sent}`} maxBytes={maxBytes} />
      <label key={`allowed${sent}`} className="flex min-h-11 items-start gap-3"><input type="checkbox" name="allowed" required className="mt-0.5 size-6 shrink-0" />
        The exam is over and I am allowed to share this paper.</label>
      {same && (
        <label className="flex min-h-11 items-start gap-3 rounded-inner bg-wash p-4"><input type="checkbox" name="anyway" className="mt-0.5 size-6 shrink-0" />
          Send it anyway. My paper is different from the one already here.</label>
      )}
      <Submit className="sm:justify-self-start">Send paper</Submit>
    </ActionForm>
  );
}
