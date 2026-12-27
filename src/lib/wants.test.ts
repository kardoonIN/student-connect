import { beforeEach, expect, it } from "vitest";
import { decidePaper } from "./council";
import { all, one, openDb, run, type DB } from "./db";
import { loadViewer } from "./permissions";
import { subjectsFor, wantedPapers, wantPaper } from "./study";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id, who = (name: string) => loadViewer(db, id(name))!;
const subject = subjectsFor("ECE", 1)[0].name, ask = { subject, branch: "ECE", semester: "1" };
const alerts = (name: string, like: string) => all(db, "select 1 from notifications where user_id = ? and text like ?", id(name), like).length;
/** A second-year student and an alumnus of the same course, and one of another course. */
beforeEach(() => {
  db = openDb(":memory:");
  run(db, "delete from paper_wants");
  run(db, "update users set branch = 'ECE', year = 1 where name = 'Arjun Verma'");
  run(db, "update users set branch = 'ECE', year = 2 where name = 'Riya Sharma'");
  run(db, "update users set branch = 'ECE' where name = 'Karan Singh'");
  run(db, "update users set branch = 'CSE', year = 3 where name = 'Dev Mishra'");
});
const paper = (exam = "CT1", by = "Riya Sharma") => Number(run(db, "insert into papers (subject, branch, semester, exam_type, year, uploaded_by, size_bytes, status) values (?, 'ECE', 1, ?, 2025, ?, 1, 'pending')", subject, exam, id(by)).lastInsertRowid);

it("shows how many people need a paper, never who, and first to those who finished that semester", () => {
  wantPaper(db, who("Arjun Verma"), ask); wantPaper(db, who("Arjun Verma"), ask); wantPaper(db, who("Dev Mishra"), ask);
  expect(wantedPapers(db, who("Arjun Verma"))).toEqual([{ subject, branch: "ECE", semester: 1, exam_type: "", people: 2, mine: 1, sat: 0 }]);
  expect(wantedPapers(db, who("Riya Sharma"))[0]).toMatchObject({ sat: 1, mine: 0 });
  expect(wantedPapers(db, who("Dev Mishra"))[0].sat).toBe(0);
});
it("alerts seniors and alumni of that course once a week, and nobody else", () => {
  wantPaper(db, who("Arjun Verma"), ask); wantPaper(db, who("Arjun Verma"), { ...ask, exam_type: "CT1" });
  expect(["Riya Sharma", "Karan Singh", "Dev Mishra", "Arjun Verma"].map(n => alerts(n, "Juniors of your course%"))).toEqual([1, 1, 0, 0]);
  run(db, "update notifications set created_at = datetime('now', '-8 days')");
  wantPaper(db, who("Arjun Verma"), { ...ask, exam_type: "CT2" });
  expect(alerts("Riya Sharma", "Juniors of your course%")).toBe(2);
});
it("when the council approves a paper, everyone who asked is told and it leaves the list", () => {
  wantPaper(db, who("Arjun Verma"), ask); wantPaper(db, who("Dev Mishra"), { ...ask, exam_type: "CT1" }); wantPaper(db, who("Arjun Verma"), { ...ask, exam_type: "CT2" });
  decidePaper(db, who("Aditi Rao"), { id: paper(), decision: "no", note: "Blurred" });
  expect(wantedPapers(db, who("Arjun Verma"))).toHaveLength(3);
  decidePaper(db, who("Aditi Rao"), { id: paper(), decision: "yes" });
  expect([alerts("Arjun Verma", "A paper you asked for%"), alerts("Dev Mishra", "A paper you asked for%")]).toEqual([1, 1]);
  expect(wantedPapers(db, who("Arjun Verma")).map(w => w.exam_type)).toEqual(["CT2"]);
});
it("refuses unconfirmed people, free text and more than ten", () => {
  const waiting = one<{ name: string }>(db, "select name from users where verified = 0")!.name;
  expect(() => wantPaper(db, who(waiting), ask)).toThrow(/confirm your account/);
  expect([wantedPapers(db, who(waiting)), wantedPapers(db, null)]).toEqual([[], []]);
  expect(() => wantPaper(db, who("Arjun Verma"), { ...ask, subject: "Call me on this number" })).toThrow(/from the list/);
  expect(() => wantPaper(db, who("Arjun Verma"), { ...ask, branch: "MBA", semester: "7" })).toThrow(/from the list/);
  const many = [1, 2, 3].flatMap(semester => subjectsFor("ECE", semester).map(s => ({ subject: s.name, branch: "ECE", semester }))).slice(0, 11);
  many.slice(0, 10).forEach(m => wantPaper(db, who("Arjun Verma"), m));
  expect(() => wantPaper(db, who("Arjun Verma"), many[10])).toThrow(/10 papers/);
});
it("taking it back removes only my own request", () => {
  wantPaper(db, who("Arjun Verma"), ask); wantPaper(db, who("Dev Mishra"), ask);
  wantPaper(db, who("Arjun Verma"), { ...ask, want: "0" });
  expect(wantedPapers(db, who("Dev Mishra"))[0]).toMatchObject({ people: 1, mine: 1 });
});
