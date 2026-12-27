import fs from "node:fs";
import path from "node:path";
import type { SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { allow, parse } from "./act";
import { all, audit, DATA_DIR, notify, one, run, type DB, type Paper } from "./db";
import { todayIST } from "./format";
import { BRANCHES, EXAM_TYPES, PROGRAMMES, yearsOf } from "./options";
import { canOpenPaper, canUploadPaper, isHead, isVerified, type Viewer } from "./permissions";
import { SUBJECTS, type Subject } from "../college/subjects";

export const MAX_PDF = 10 * 1024 * 1024;
export const MAX_SHOWN = 300;
const MAX_WAITING = 10;
export const MAX_SUBJECT = 120;
const UPLOADS = path.join(DATA_DIR, "uploads");

export const paperName = (p: Pick<Paper, "subject" | "exam_type" | "year">) => `${p.subject}, ${p.exam_type} ${p.year}`;
/** For "like ? escape '\'": finds the typed text anywhere, with % and _ taken literally. */
export const contains = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;
const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();
/** The subjects of a course in one semester. Empty until both are chosen. */
export const subjectsFor = (branch?: string, semester?: number): Subject[] => SUBJECTS[PROGRAMMES.find(p => p.short === branch)?.id ?? ""]?.[semester ?? 0] ?? [];
/** "ICS301" becomes "Data Structures", so people can search by the code. */
const nameOfCode = (q: string) => Object.values(SUBJECTS).flatMap(s => Object.values(s)).flat().find(s => same(s?.code, q))?.name;
/** The semester a student is in now. shortcut: odd semesters from July to December, even ones from January to June, change it when the college shares its calendar. */
export const semesterNow = (v: Viewer | null, today = todayIST()) =>
  v?.user.kind === "student" && v.user.year ? v.user.year * 2 - (Number(today.slice(5, 7)) >= 7 ? 1 : 0) : undefined;
const thisYear = () => Number(todayIST().slice(0, 4));

// Values in the URL that make no sense are ignored, so an old link still shows papers.
const Filters = z.object({
  q: z.string().trim().max(MAX_SUBJECT).catch(""),
  branch: z.enum(BRANCHES).optional().catch(undefined),
  semester: z.coerce.number().int().min(1).max(8).optional().catch(undefined),
  exam_type: z.enum(EXAM_TYPES).optional().catch(undefined),
  year: z.coerce.number().int().min(1).optional().catch(undefined),
  saved: z.literal("1").optional().catch(undefined),
});

/** Reads the filters from the URL. A student who opens the page without any starts with their own course and semester. */
export function readFilters(params: Record<string, string | string[] | undefined>, v: Viewer | null) {
  const f = Filters.parse(params);
  if (f.semester && f.semester > yearsOf(f.branch) * 2) f.semester = undefined;
  const mine = v?.user.kind === "student" && !Object.keys(Filters.shape).some(k => k in params);
  return mine ? { ...f, branch: v.user.branch as typeof f.branch, semester: semesterNow(v), mine } : { ...f, mine };
}

export type PaperRow = Paper & { saved: number };
/** Approved papers, all years of a subject together, newest first. */
export function findPapers(db: DB, v: Viewer | null, f: Partial<ReturnType<typeof readFilters>>): PaperRow[] {
  const where = ["p.status = 'approved'"], args: SQLInputValue[] = [v?.user.id ?? null];
  if (f.q) { where.push("p.subject like ? escape '\\'"); args.push(contains(nameOfCode(f.q) ?? f.q)); }
  for (const k of ["branch", "semester", "exam_type", "year"] as const)
    if (f[k]) { where.push(`p.${k} = ?`); args.push(f[k]); }
  if (f.saved) where.push("saved = 1");
  return all(db, `select p.*, exists(select 1 from saved_papers s where s.paper_id = p.id and s.user_id = ?) saved
    from papers p where ${where.join(" and ")} order by p.subject collate nocase, p.year desc, p.exam_type, p.branch limit ${MAX_SHOWN}`, ...args);
}

export const knownSubjects = (db: DB) =>
  all<{ subject: string }>(db, "select distinct subject from papers where status = 'approved' order by subject collate nocase").map(r => r.subject);
/** The subjects of a course and semester with the number of papers each one has. Those with papers come first, also when they are not in the list. */
export function subjectsWithPapers(db: DB, branch?: string, semester?: number): (Subject & { papers: number })[] {
  if (!branch || !semester) return [];
  const have = all<{ subject: string; n: number }>(db, "select subject, count(*) n from papers where status = 'approved' and branch = ? and semester = ? group by subject collate nocase", branch, semester), list = subjectsFor(branch, semester);
  return [...have.filter(h => !list.some(s => same(s.name, h.subject))).map(h => ({ name: h.subject, papers: h.n })), ...list.map(s => ({ ...s, papers: have.find(h => same(h.subject, s.name))?.n ?? 0 }))]
    .sort((a, b) => +!!b.papers - +!!a.papers);
}
export const examYears = (db: DB) =>
  all<{ year: number }>(db, "select distinct year from papers where status = 'approved' order by year desc").map(r => r.year);
export const myUploads = (db: DB, v: Viewer) => all<Paper>(db, "select * from papers where uploaded_by = ? order by id desc", v.user.id);

export function savePaper(db: DB, v: Viewer, input: FormData | Record<string, unknown>) {
  const d = parse(z.object({ id: z.coerce.number().int(), save: z.enum(["0", "1"]) }), input);
  const p = one<Paper>(db, "select * from papers where id = ?", d.id);
  allow(!!p && canOpenPaper(v, p));
  if (d.save === "0") {
    run(db, "delete from saved_papers where user_id = ? and paper_id = ?", v.user.id, p.id);
    return "Removed from your saved papers.";
  }
  run(db, "insert or ignore into saved_papers (user_id, paper_id) values (?, ?)", v.user.id, p.id);
  return "Paper saved.";
}

const Upload = z.object({
  subject: z.string("Choose the subject.").trim().min(2, "Choose the subject.").max(MAX_SUBJECT, `Keep the subject under ${MAX_SUBJECT} letters.`).transform(s => s.replace(/\s+/g, " ")),
  /** Set when the person says the subject is not in the list of the course. */
  other: z.string().optional(),
  branch: z.enum(BRANCHES, "Choose the course."),
  semester: z.coerce.number("Choose the semester.").int("Choose the semester.").min(1, "Choose the semester.").max(8, "Choose the semester."),
  exam_type: z.enum(EXAM_TYPES, "Choose the exam type."),
  year: z.coerce.number("Enter the year of the exam.").int("Enter the year of the exam.").min(1984, "Enter the year of the exam, for example 2025.")
    .refine(y => y <= thisYear(), "The year of the exam cannot be in the future."),
  allowed: z.literal("on", "Tick the box to say that the exam is over and you are allowed to share this paper."),
  anyway: z.string().optional(),
}).refine(d => d.semester <= yearsOf(d.branch) * 2, "This course has only 4 semesters. Choose the semester again.");
export const SAME_PAPER = "A paper with the same subject, course, semester, exam type and year is already here or waiting for a check. If yours is different, tick “Send it anyway” and send it again.";

/** `file` is the random name to store under. If this or the commit after it fails, the caller deletes that file. */
export function addPaper(db: DB, v: Viewer, input: FormData | Record<string, unknown>, bytes: Uint8Array, file: string) {
  allow(canUploadPaper(v), "The council has to confirm your account before you can add a paper.");
  const d = parse(Upload, input);
  allow(bytes.length > 0, "Choose a PDF file.");
  allow(bytes.length <= MAX_PDF, "That file is larger than 10 MB. Make it smaller and try again.");
  allow(Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-", "That file is not a PDF. Save or scan the paper as a PDF and try again.");
  const waiting = one<{ n: number }>(db, "select count(*) n from papers where uploaded_by = ? and status = 'pending'", v.user.id)!.n;
  allow(waiting < MAX_WAITING, `You have ${MAX_WAITING} papers waiting for a check. You can add more once some of them are checked.`);

  const listed = subjectsFor(d.branch, d.semester).find(s => same(s.name, d.subject) || same(s.code, d.subject));
  allow(!!listed || !!d.other, "Choose a subject from the list of this course and semester. If yours is missing, tap “My subject is not in the list” and type its name.");
  // Keep one spelling for each subject, so that its papers stay in one group.
  const typed = listed?.name ?? d.subject, subject = one<{ subject: string }>(db, "select subject from papers where subject = ? collate nocase and status != 'rejected' limit 1", typed)?.subject ?? typed;
  const twin = one(db, "select 1 from papers where subject = ? and branch = ? and semester = ? and exam_type = ? and year = ? and status != 'rejected'",
    subject, d.branch, d.semester, d.exam_type, d.year);
  allow(!twin || !!d.anyway, SAME_PAPER);

  // Nobody stands above a General Secretary, so their own paper needs no second check. It is still recorded.
  const live = isHead(v);
  const { lastInsertRowid } = run(db, "insert into papers (subject, branch, semester, exam_type, year, file_name, size_bytes, uploaded_by, status, reviewed_by) values (?,?,?,?,?,?,?,?,?,?)",
    subject, d.branch, d.semester, d.exam_type, d.year, file, bytes.length, v.user.id, live ? "approved" : "pending", live ? v.user.id : null);
  audit(db, v.user.id, live ? "Published paper" : "Added paper", `paper ${lastInsertRowid}`, paperName({ ...d, subject }));
  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS, file), bytes, { flag: "wx" });
  if (live) answerWants(db, { ...d, subject, uploaded_by: v.user.id });
  return live ? "Paper added. Everyone can open it now." : "Paper sent. It is waiting for a check by the council. We will tell you when it is decided.";
}
export const deleteStoredFile = (file: string) => fs.rmSync(path.join(UPLOADS, file), { force: true });

/** Finds the stored PDF if this person may open it. */
export function openPaper(db: DB, v: Viewer | null, id: number): { status: number; error: string } | { file: string; size: number; name: string } {
  if (!v) return { status: 401, error: "Sign in to open this paper." };
  const p = one<Paper>(db, "select * from papers where id = ?", id);
  if (!p) return { status: 404, error: "This paper does not exist." };
  if (!canOpenPaper(v, p)) return { status: 403, error: "You can't open this paper. It is not approved yet, or your account is not confirmed." };
  const file = p.file_name && /^[a-f0-9]+\.pdf$/.test(p.file_name) ? path.join(UPLOADS, p.file_name) : null;
  const size = file && fs.statSync(file, { throwIfNoEntry: false })?.size;
  if (!file || !size) return { status: 404, error: "There is no file for this paper." };
  return { file, size, name: paperName(p).toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".pdf" };
}

// Papers that people ask for. One row for each person and paper, so "I need it too" is the same as asking.

const MAX_WANTS = 10;
export type Want = { subject: string; branch: string; semester: number; exam_type: string; people: number; mine: number; /** This person has finished that semester of the same course, so they may still have it. */ sat: number };
/** Wanted papers with the number of people, and never their names. Those this person may have come first. */
export function wantedPapers(db: DB, v: Viewer | null): Want[] {
  if (!isVerified(v)) return [];
  const { id, branch, kind, year } = v.user;
  return all<Want>(db, `select w.subject, w.branch, w.semester, w.exam_type, count(*) people, max(w.user_id = ?1) mine, w.branch = ?2 and w.semester <= ?3 sat
    from paper_wants w group by w.subject, w.branch, w.semester, w.exam_type order by sat desc, w.branch = ?2 desc, people desc, max(w.created_at) desc limit 100`, id, branch, kind === "alumni" ? 8 : ((year ?? 1) - 1) * 2);
}

const Ask = z.object({
  subject: z.string("Choose the subject.").trim().min(2, "Choose the subject.").max(MAX_SUBJECT), branch: z.enum(BRANCHES, "Choose the course."),
  semester: z.coerce.number("Choose the semester.").int().min(1, "Choose the semester.").max(8, "Choose the semester."),
  exam_type: z.union([z.enum(EXAM_TYPES), z.literal("")], "Choose the exam.").default(""), want: z.enum(["0", "1"]).default("1"),
});
export function wantPaper(db: DB, v: Viewer, input: FormData | Record<string, unknown>): string {
  allow(isVerified(v), "The council has to confirm your account before you can ask for a paper.");
  const d = parse(Ask, input), key = [d.branch, d.semester, d.exam_type] as const;
  if (d.want === "0") {
    run(db, "delete from paper_wants where user_id = ? and subject = ? and branch = ? and semester = ? and exam_type = ?", v.user.id, d.subject, ...key);
    return "You no longer ask for it.";
  }
  // Only subjects the app knows, so nobody can write a message to everyone here.
  const subject = subjectsWithPapers(db, d.branch, d.semester).find(s => same(s.name, d.subject))?.name;
  allow(!!subject, "Choose a subject from the list of this course and semester.");
  allow(one<{ n: number }>(db, "select count(*) n from paper_wants where user_id = ?", v.user.id)!.n < MAX_WANTS, `You can ask for ${MAX_WANTS} papers at a time. Take one back first.`);
  run(db, "insert or ignore into paper_wants (user_id, subject, branch, semester, exam_type) values (?, ?, ?, ?, ?)", v.user.id, subject, ...key);
  // People who have finished that semester hear about it, at most once a week however many papers are asked for.
  const ask = "Juniors of your course need question papers. If you still have some, you can add them.";
  for (const u of all<{ id: number }>(db, `select u.id from users u where u.branch = ?2 and u.verified = 1 and u.suspended = 0 and u.id != ?3
      and (u.kind = 'alumni' or (u.year - 1) * 2 >= ?4) and not exists (select 1 from notifications n where n.user_id = u.id and n.link = '/study/wanted' and n.text = ?1 and datetime(n.created_at) > datetime('now', '-7 days'))`,
    ask, d.branch, v.user.id, d.semester)) notify(db, u.id, ask, "/study/wanted", "papers");
  return "You asked for it. You get an alert when someone adds it.";
}

/** Tells everyone who asked for this paper, and takes it off the list. Call it when a paper opens for everyone. */
export function answerWants(db: DB, p: Pick<Paper, "subject" | "branch" | "semester" | "exam_type" | "year" | "uploaded_by">) {
  const match = "subject = ? and branch = ? and semester = ? and exam_type in ('', ?)", args = [p.subject, p.branch, p.semester, p.exam_type];
  const link = `/study?${new URLSearchParams({ branch: p.branch, semester: String(p.semester), q: p.subject })}`;
  for (const w of all<{ user_id: number }>(db, `select distinct user_id from paper_wants where ${match}`, ...args))
    if (w.user_id !== p.uploaded_by) notify(db, w.user_id, `A paper you asked for is here: ${paperName(p)}.`, link);
  run(db, `delete from paper_wants where ${match}`, ...args);
}
