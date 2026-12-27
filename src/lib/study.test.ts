import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { all, one, openDb, run, type DB, type Paper } from "./db";
import { todayIST } from "./format";
import { loadViewer } from "./permissions";
import { BRANCHES, semestersOf } from "./options";
import * as s from "./study";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const pdf = new TextEncoder().encode("%PDF-1.4 test");
const good = { subject: "Control Systems", other: "on", branch: "EE", semester: "5", exam_type: "End semester", year: "2024", allowed: "on" };
let n = 0;
const file = () => `${(++n).toString(16).padStart(8, "a")}.pdf`;
const add = (name: string, change: object = {}, bytes = pdf) => s.addPaper(db, who(name), { ...good, ...change }, bytes, file());
const count = () => one<{ n: number }>(db, "select count(*) n from papers")!.n;
const write = vi.spyOn(fs, "writeFileSync");
beforeEach(() => {
  db = openDb(":memory:");
  write.mockReset().mockImplementation(() => {});
  vi.spyOn(fs, "mkdirSync").mockImplementation(() => undefined);
});
afterEach(() => { vi.mocked(fs.mkdirSync).mockRestore(); });

describe("finding papers", () => {
  const subjects = (f: Parameters<typeof s.findPapers>[2]) => s.findPapers(db, null, f).map(p => p.subject);
  it("shows approved papers only, with one subject's papers together", () => {
    const list = subjects({});
    expect(list).toHaveLength(one<{ n: number }>(db, "select count(*) n from papers where status = 'approved'")!.n);
    expect(list).not.toContain("Thermodynamics");
    expect(list.indexOf("Data Structures") + 1).toBe(list.lastIndexOf("Data Structures"));
  });
  it("filters by every field and takes % and _ literally", () => {
    expect(subjects({ q: "data st" })).toEqual(["Data Structures", "Data Structures"]);
    expect(subjects({ q: "%" })).toEqual([]);
    expect(subjects({ q: "a_a" })).toEqual([]);
    expect(subjects({ branch: "ECE", semester: 3, exam_type: "End semester", year: 2025 })).toEqual(["Digital Electronics"]);
  });
  it("finds a subject by its code", () => {
    expect(subjects({ q: "cse301" })).toEqual(["Data Structures", "Data Structures"]);
  });
  it("offers only the subjects of the chosen course and semester, those with papers first", () => {
    const cse = s.subjectsWithPapers(db, "CSE", 3), last = cse.findLastIndex(x => x.papers);
    expect(cse.find(x => x.code === "CSE301")).toMatchObject({ name: "Data Structures", papers: 2 });
    expect(cse.slice(0, last).every(x => x.papers)).toBe(true);
    expect(s.subjectsWithPapers(db, "CSE", 3).filter(x => x.name === "Mathematics III")).toEqual([{ name: "Mathematics III", papers: 1 }]);
    expect(s.subjectsWithPapers(db, "ME", 3).find(x => x.name === "Thermodynamics")!.papers).toBe(0); // its paper is not checked yet
    expect([s.subjectsWithPapers(db, "CSE"), s.subjectsWithPapers(db, undefined, 3), s.subjectsFor("MBA", 5), s.subjectsFor("toString", 1)]).toEqual([[], [], [], []]);
    for (const b of BRANCHES) for (const sem of semestersOf(b)) expect(s.subjectsFor(b, sem).length, `${b} ${sem}`).toBeGreaterThan(0);
  });
  it("knows the semester from the year and the month, and only for students", () => {
    expect([s.semesterNow(who("Riya Sharma"), "2026-12-24"), s.semesterNow(who("Riya Sharma"), "2027-02-01"), s.semesterNow(who("Nikhil Bansal"), "2026-08-01")]).toEqual([3, 4, 1]);
    expect([s.semesterNow(who("Karan Singh")), s.semesterNow(null)]).toEqual([undefined, undefined]);
  });
  it("starts a student with their own course and semester, only when the URL has no filters", () => {
    const riya = who("Riya Sharma");
    expect(s.readFilters({}, riya)).toMatchObject({ branch: "CSE", semester: s.semesterNow(riya), mine: true });
    expect(s.readFilters({ branch: "" }, riya)).toMatchObject({ branch: undefined, mine: false });
    expect(s.readFilters({ q: "data" }, riya).branch).toBeUndefined();
    expect(s.readFilters({}, null).branch).toBeUndefined();
    expect(s.readFilters({}, who("Karan Singh")).branch).toBeUndefined();
    expect(s.readFilters({ semester: "99", year: "x", branch: "' or 1=1", q: ["a", "b"] }, riya)).toMatchObject({ q: "", semester: undefined, year: undefined, branch: undefined });
  });
  it("keeps each person's saved papers apart", () => {
    const riya = who("Riya Sharma"), id = s.findPapers(db, riya, {})[0].id;
    s.savePaper(db, riya, { id, save: "1" });
    s.savePaper(db, riya, { id, save: "1" });
    expect(s.findPapers(db, riya, { saved: "1" }).map(p => p.id)).toEqual([id]);
    expect(s.findPapers(db, who("Arjun Verma"), { saved: "1" })).toEqual([]);
    expect(s.findPapers(db, null, { saved: "1" })).toEqual([]);
    s.savePaper(db, riya, { id, save: "0" });
    expect(s.findPapers(db, riya, { saved: "1" })).toEqual([]);
  });
  it("refuses to save a paper the person may not open", () => {
    const pending = one<Paper>(db, "select * from papers where status = 'pending'")!;
    expect(() => s.savePaper(db, who("Arjun Verma"), { id: pending.id, save: "1" })).toThrow(/permission/);
    expect(() => s.savePaper(db, who("Pooja Yadav"), { id: 1, save: "1" })).toThrow(/permission/);
  });
});

describe("adding a paper", () => {
  it("stores it as waiting for a check, under the random name", () => {
    expect(add("Riya Sharma")).toMatch(/waiting for a check/);
    const p = one<Paper>(db, "select * from papers order by id desc")!;
    expect(p).toMatchObject({ status: "pending", subject: "Control Systems", size_bytes: pdf.length });
    expect(p.file_name).toMatch(/^[a-f0-9]+\.pdf$/);
    expect(write).toHaveBeenCalledOnce();
  });
  it("takes a subject only from the list of that course and semester, unless the person says it is not there", () => {
    const listed = { other: undefined, branch: "CSE", semester: "3", exam_type: "CT2" };
    for (const wrong of [{ subject: "Control Systems" }, { subject: "Data Structures", branch: "MBA", semester: "1" }, { subject: "Data Structures", semester: "5" }, { subject: "" }])
      expect(() => add("Riya Sharma", { ...listed, ...wrong }), JSON.stringify(wrong)).toThrow(/Choose/);
    add("Riya Sharma", { ...listed, subject: "cse303" });
    expect(one<Paper>(db, "select * from papers order by id desc")!.subject).toBe("Discrete Structures and Theory of Logic");
    const longest = s.subjectsFor("CSE", 6).reduce((a, b) => (b.name.length > a.name.length ? b : a)).name;
    add("Riya Sharma", { ...listed, semester: "6", subject: longest });
    expect(s.readFilters({ q: longest }, null).q).toBe(longest);
  });
  it("refuses people who are not confirmed or are suspended", () => {
    expect(() => add("Pooja Yadav")).toThrow(/confirm/);
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(() => add("Riya Sharma")).toThrow(/confirm/);
  });
  it("refuses a file that is not a PDF, is empty or is too large", () => {
    expect(() => add("Riya Sharma", {}, new TextEncoder().encode("MZ renamed.pdf"))).toThrow(/not a PDF/);
    expect(() => add("Riya Sharma", {}, new Uint8Array())).toThrow(/Choose a PDF/);
    const big = new Uint8Array(s.MAX_PDF + 1);
    big.set(pdf);
    expect(() => add("Riya Sharma", {}, big)).toThrow(/10 MB/);
    expect(write).not.toHaveBeenCalled();
  });
  it("refuses a future year, a wrong semester and a missing promise", () => {
    expect(() => add("Riya Sharma", { year: String(+todayIST().slice(0, 4) + 1) })).toThrow(/future/);
    expect(() => add("Riya Sharma", { semester: "9" })).toThrow(/semester/);
    expect(() => add("Riya Sharma", { branch: "MBA", semester: "5" })).toThrow(/only 4 semesters/);
    for (const exam_type of ["Mid semester", "Quiz"]) expect(() => add("Riya Sharma", { exam_type })).toThrow(/exam type/);
    expect(s.readFilters({ branch: "MBA", semester: "7" }, null).semester).toBeUndefined();
    expect(() => add("Riya Sharma", { allowed: undefined })).toThrow(/Tick the box/);
  });
  it("warns about the same paper, in any letter case, and lets the person send it anyway", () => {
    const same = { subject: "data  structures", branch: "CSE", semester: "3", exam_type: "End semester", year: "2025" };
    expect(() => add("Riya Sharma", same)).toThrow(s.SAME_PAPER);
    add("Riya Sharma", { ...same, anyway: "on" });
    expect(one<Paper>(db, "select * from papers order by id desc")!.subject).toBe("Data Structures");
  });
  it("allows 10 waiting papers for each person", () => {
    for (let i = 0; i < 10; i++) add("Arjun Verma", { subject: `Subject ${i}` });
    expect(() => add("Arjun Verma")).toThrow(/10 papers waiting/);
    add("Riya Sharma");
  });
  it("writes no file when the database refuses the row", () => {
    const before = count();
    db.exec("create trigger no before insert on papers begin select raise(abort, 'no'); end");
    expect(() => add("Riya Sharma")).toThrow();
    expect(count()).toBe(before);
    expect(write).not.toHaveBeenCalled();
  });
});

describe("opening a paper", () => {
  const stored = (name: string) => { run(db, "update papers set file_name = ? where status = 'pending'", name); return one<Paper>(db, "select * from papers where status = 'pending'")!.id; };
  const status = (name: string | null, id: number) => { const r = s.openPaper(db, name ? who(name) : null, id); return "status" in r ? r.status : 200; };
  it("opens a waiting paper only for its uploader and the council", () => {
    const stat = vi.spyOn(fs, "statSync").mockReturnValue({ size: 9 } as fs.Stats);
    const id = stored("ab12.pdf");
    expect(status(null, id)).toBe(401);
    expect(status("Arjun Verma", id)).toBe(403);
    expect(status("Dev Mishra", id)).toBe(403);
    expect(status("Pooja Yadav", id)).toBe(403);
    expect(status("Riya Sharma", id)).toBe(200);
    expect(status("Mohit Saxena", id)).toBe(200);
    expect(s.openPaper(db, who("Riya Sharma"), id)).toMatchObject({ name: "thermodynamics-end-semester-2025.pdf" });
    stat.mockRestore();
  });
  it("never follows a stored name that is not a plain random name", () => {
    for (const bad of ["../student-connect.db", "..\\x.pdf", "a/b.pdf", "ab12.pdf.exe", ""]) expect(status("Riya Sharma", stored(bad))).toBe(404);
  });
  it("says 404 when the paper or its file is missing", () => {
    expect(status("Riya Sharma", 9999)).toBe(404);
    expect(status("Riya Sharma", NaN)).toBe(404);
    expect(status("Riya Sharma", all<Paper>(db, "select * from papers where file_name is null")[0].id)).toBe(404);
    expect(status("Riya Sharma", stored("abcdef0123.pdf"))).toBe(404);
  });
});
