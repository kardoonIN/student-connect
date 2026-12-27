import type { Metadata } from "next";
import Link from "next/link";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { fileSize, longDate, todayIST, utcToIST } from "@/lib/format";
import { canUploadPaper, isHead } from "@/lib/permissions";
import { knownSubjects, MAX_PDF, myUploads, paperName, readFilters, subjectsFor, subjectsWithPapers } from "@/lib/study";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Add a paper" };

const STATUS = { pending: ["Waiting for a check", ""], approved: ["Approved", "tag-good"], rejected: ["Not approved", "tag-alert"] } as const;

export default async function AddPaper({ searchParams }: PageProps<"/study/upload">) {
  const v = await getViewer(), db = getDb(), f = readFilters(await searchParams, v);
  if (!v) return <Page title="Add a paper"><Empty action={<Link className="btn" href="/signin">Sign in</Link>}>Sign in to add a question paper for others.</Empty></Page>;
  if (!canUploadPaper(v)) return <NoAccess>You can add papers once the council confirms your account.</NoAccess>;
  const mine = myUploads(db, v);
  return (
    <Page title="Add a paper" intro={<>{isHead(v) ? "Your papers are open to everyone at once." : "Someone from the council checks each paper before others can open it."} <Link className="link" href="/study">See all papers</Link></>}>
      <div className="mb-14"><UploadForm wanted={subjectsWithPapers(db, f.branch, f.semester).find(s => s.name === f.q)} subjects={subjectsFor(f.branch, f.semester)} known={knownSubjects(db)} course={f.branch ?? ""} semester={String(f.semester ?? "")} thisYear={+todayIST().slice(0, 4)} maxBytes={MAX_PDF} /></div>
      <Section title="My uploads">
        {mine.length ? (
          <ul className="rows">
            {mine.map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base">{paperName(p)}</h3>
                  <p className="hint">Semester {p.semester}, {p.branch}. {p.file_name ? fileSize(p.size_bytes) : "Sample entry, no file"}. Sent {longDate(utcToIST(p.created_at))}</p>
                  <p className="mt-1"><span className={`tag ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span></p>
                  {p.review_note && <p className="mt-1">Note from the council: {p.review_note}</p>}
                </div>
                {p.file_name && <a href={`/api/papers/${p.id}`} target="_blank" className="btn btn-line btn-small shrink-0">Open<span className="sr-only"> {paperName(p)} in a new tab</span></a>}
              </li>
            ))}
          </ul>
        ) : <Empty>You have not added any papers. The ones you send will show here with their status.</Empty>}
      </Section>
    </Page>
  );
}
