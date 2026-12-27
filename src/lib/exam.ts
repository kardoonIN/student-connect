import { z } from "zod";
import { allow, parse } from "./act";
import { channelList } from "./chat";
import { classItems, hasClass } from "./class";
import { audit, run, type ClassItem, type DB } from "./db";
import { addDays, longDate, todayIST } from "./format";
import type { Viewer } from "./permissions";
import { findPapers, semesterNow, type PaperRow } from "./study";

const TESTS: readonly string[] = ["CT1", "CT2", "Makeup CT"];
/** How long someone can turn it on for. It always ends by itself, so nobody misses the campus for a whole term. */
export const EXAM_DAYS = [7, 14, 21] as const;

/** Exam mode is on for this student today. */
export const inExams = (v: Viewer | null, today = todayIST()): boolean => hasClass(v) && v.user.exam_until >= today;

const tests = (db: DB, v: Viewer, today: string) => classItems(db, v).filter(i => TESTS.includes(i.kind) && i.due_on >= today);
/** The last day of this round of tests, when the class has dates: tests with no more than a week between them. */
export function lastTest(db: DB, v: Viewer, today = todayIST()): string | null {
  let last: string | null = null;
  for (const t of tests(db, v, today)) {
    if (t.due_on > addDays(last ?? today, 7) || t.due_on > addDays(today, 21)) break;
    last = t.due_on;
  }
  return last;
}
/** A test of the class within a week, while exam mode is off and the student has not said no to this round. */
export function examOffer(db: DB, v: Viewer, today = todayIST()): { test: ClassItem; until: string } | null {
  if (!hasClass(v) || inExams(v, today)) return null;
  const until = lastTest(db, v, today), test = until ? tests(db, v, today)[0] : null;
  return test && until && v.user.exam_no < test.due_on ? { test, until } : null;
}

const Choice = z.object({ set: z.enum(["on", "off", "no"]), days: z.enum(["", "7", "14", "21"], "Choose how long.").default("") });
/** `on` without days runs until the last test of the class. `no` puts the offer away until the next round. */
export function setExam(db: DB, v: Viewer, input: FormData | Record<string, unknown>): string {
  allow(hasClass(v), "Exam mode is for current students with a confirmed account.");
  const d = parse(Choice, input), today = todayIST(), last = lastTest(db, v, today);
  if (d.set === "on") {
    const until = d.days ? addDays(today, Number(d.days) - 1) : last;
    allow(!!until, "Your class has no test dates yet. Choose how long.");
    run(db, "update users set exam_until = ? where id = ?", until, v.user.id);
    audit(db, v.user.id, "Turned on exam mode", `user ${v.user.id}`, until);
    return `Exam mode is on until ${longDate(until)}. Good luck!`;
  }
  // Turning it off early is also a no for the tests that are left.
  run(db, "update users set exam_until = '', exam_no = ? where id = ?", last ?? today, v.user.id);
  // News that was held for the tests comes now.
  run(db, "update notifications set show_at = null where user_id = ? and topic != '' and datetime(show_at) > datetime('now')", v.user.id);
  if (d.set === "off") audit(db, v.user.id, "Turned off exam mode", `user ${v.user.id}`, "");
  return d.set === "off" ? "Exam mode is off. Home is back to normal." : "All right. You can turn it on in Study at any time.";
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Everything Home shows in exam mode: the dates of the class with the next test in front, papers with the next subjects first, and the class chat. */
export function examDesk(db: DB, v: Viewer, today = todayIST()) {
  const all = classItems(db, v).filter(i => i.due_on >= today), next = all.find(i => TESTS.includes(i.kind)) ?? all[0], dates = next ? [next, ...all.filter(i => i !== next)] : [], order = dates.map(i => i.title), bySubject = new Map<string, PaperRow[]>();
  for (const p of findPapers(db, v, { branch: v.user.branch as never, semester: semesterNow(v, today) })) bySubject.set(p.subject, [...(bySubject.get(p.subject) ?? []), p]);
  const place = (s: string) => { const i = order.findIndex(t => same(t, s)); return i < 0 ? order.length : i; };
  return {
    dates, until: v.user.exam_until, papers: [...bySubject].sort((a, b) => place(a[0]) - place(b[0])),
    /** Subjects with a date but without any paper, so the student can ask for one. */
    missing: [...new Set(dates.filter(i => TESTS.includes(i.kind) && ![...bySubject.keys()].some(s => same(s, i.title))).map(i => i.title))],
    chat: channelList(db, v).find(c => c.kind === "class"),
  };
}
