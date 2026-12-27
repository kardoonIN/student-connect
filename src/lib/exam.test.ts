import { beforeEach, describe, expect, it } from "vitest";
import { saveClassItem } from "./class";
import { one, openDb, run, type DB } from "./db";
import { examDesk, examOffer, inExams, lastTest, setExam } from "./exam";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";
import { semesterNow } from "./study";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const REP = "Harsh Pandey", RIYA = "Riya Sharma", today = todayIST(), day = (n: number) => addDays(today, n);
const test = (title: string, days: number, kind = "CT1") => saveClassItem(db, who(REP), { kind, title, due_on: day(days) });
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from class_items"); });

describe("exam mode", () => {
  it("is offered a week before a test, until the last test of that round", () => {
    test("Data Structures", 8);
    expect(examOffer(db, who(RIYA))).toBeNull();
    test("Operating Systems", 3, "Assignment");
    expect(examOffer(db, who(RIYA))).toBeNull();
    test("Discrete Maths", 5); test("Makeup", 20, "Makeup CT");
    // Tests 5 and 8 days away are one round. The one on day 20 is another.
    expect(examOffer(db, who(RIYA))).toMatchObject({ test: { title: "Discrete Maths" }, until: day(8) });
  });
  it("runs until that day and then ends by itself", () => {
    test("Data Structures", 4);
    expect(inExams(who(RIYA))).toBe(false);
    setExam(db, who(RIYA), { set: "on" });
    const v = who(RIYA);
    expect([inExams(v), inExams(v, day(4)), inExams(v, day(5))]).toEqual([true, true, false]);
    expect(examOffer(db, v)).toBeNull();
    // Only their own.
    expect(inExams(who(REP))).toBe(false);
  });
  it("a no, or turning it off early, is respected until the next round of tests", () => {
    test("Data Structures", 4);
    setExam(db, who(RIYA), { set: "no" });
    expect(examOffer(db, who(RIYA))).toBeNull();
    setExam(db, who(RIYA), { set: "on" }); setExam(db, who(RIYA), { set: "off" });
    expect(inExams(who(RIYA))).toBe(false);
    expect(examOffer(db, who(RIYA))).toBeNull();
    run(db, "delete from class_items"); test("Networks", 6, "CT2");
    expect(examOffer(db, who(RIYA))?.test.title).toBe("Networks");
  });
  it("needs a length when the class has no dates, and never more than three weeks", () => {
    expect(lastTest(db, who(RIYA))).toBeNull();
    expect(() => setExam(db, who(RIYA), { set: "on" })).toThrow(/Choose how long/);
    expect(() => setExam(db, who(RIYA), { set: "on", days: "90" })).toThrow(/Choose how long/);
    setExam(db, who(RIYA), { set: "on", days: "14" });
    expect(who(RIYA).user.exam_until).toBe(day(13));
  });
  it("alumni and unconfirmed people cannot use it", () => {
    for (const name of ["Karan Singh", "Pooja Yadav"]) {
      expect(() => setExam(db, who(name), { set: "on", days: "7" }), name).toThrow(/current students/);
      run(db, "update users set exam_until = ? where name = ?", day(5), name);
      expect([inExams(who(name)), examOffer(db, who(name))], name).toEqual([false, null]);
    }
  });
  it("shows the class's own dates and chat, and the papers of the next test first", () => {
    const v = who(RIYA), sem = semesterNow(v)!, add = (subject: string, status = "approved") => run(db, "insert into papers (subject, branch, semester, exam_type, year, size_bytes, uploaded_by, status) values (?, 'CSE', ?, 'CT1', 2025, 0, ?, ?)", subject, sem, who(REP).user.id, status);
    run(db, "delete from papers"); add("Aaa"); add("Zzz"); add("Secret", "pending");
    test("zzz", 2); test("Unknown subject", 3);
    const desk = examDesk(db, v);
    expect(desk.dates.map(d => d.title)).toEqual(["zzz", "Unknown subject"]);
    expect(desk.papers.map(p => p[0])).toEqual(["Zzz", "Aaa"]);
    // A test comes in front of an assignment that is due earlier.
    test("Sheet 3", 1, "Assignment");
    expect(examDesk(db, v).dates.map(d => d.title)).toEqual(["zzz", "Sheet 3", "Unknown subject"]);
    expect(desk.missing).toEqual(["Unknown subject"]);
    expect(desk.chat?.kind).toBe("class");
    expect(examDesk(db, who("Dev Mishra")).dates).toEqual([]);
  });
});
