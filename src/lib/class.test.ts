import { beforeEach, describe, expect, it } from "vitest";
import { classDesk, classItems, classSubjects, removeClassItem, saveClassItem } from "./class";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const REP = "Harsh Pandey", RIYA = "Riya Sharma"; // both CSE, second year
const day = addDays(todayIST(), 4), item = (over = {}) => ({ kind: "CT1", title: "Operating Systems", due_on: day, due_time: "10:30", ...over });
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from class_items"); run(db, "delete from notifications"); });
const alerts = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? and link = '/class'", id(name)).map(n => n.text);

describe("class dates", () => {
  it("show only to that class: not other years or branches, alumni, unconfirmed people or the council", () => {
    saveClassItem(db, who(REP), item());
    expect(classItems(db, who(RIYA)).map(i => i.title)).toEqual(["Operating Systems"]);
    for (const name of ["Dev Mishra", "Kavya Nair", "Karan Singh", "Pooja Yadav", "Aditi Rao", "Platform Admin"]) expect(classItems(db, who(name)), name).toEqual([]);
    expect(classItems(db, null)).toEqual([]);
    expect(alerts(RIYA)).toHaveLength(1);
    expect(alerts("Dev Mishra")).toEqual([]);
    expect(alerts(REP)).toEqual([]);
  });
  it("only the representative of that class adds, changes and removes", () => {
    saveClassItem(db, who(REP), item());
    const { id: n } = classItems(db, who(REP))[0];
    run(db, "insert into roles (user_id, role, branch, year) values (?, 'class_rep', 'CSE', 3)", id("Dev Mishra"));
    for (const name of [RIYA, "Dev Mishra", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) {
      expect(() => saveClassItem(db, who(name), item({ id: n })), name).toThrow(/class representative/);
      expect(() => removeClassItem(db, who(name), { id: n }), name).toThrow(/class representative/);
    }
    expect(() => saveClassItem(db, who(RIYA), item())).toThrow(/class representative/);
    saveClassItem(db, who("Dev Mishra"), item({ title: "Compiler Design" }));
    expect(classItems(db, who(RIYA)).map(i => i.title)).toEqual(["Operating Systems"]);
    run(db, "update roles set ends_at = '2025-06-30' where user_id = ?", id(REP));
    expect(() => saveClassItem(db, who(REP), item())).toThrow(/class representative/);
  });
  it("a new date tells the class, a new note does not", () => {
    saveClassItem(db, who(REP), item());
    const { id: n } = classItems(db, who(REP))[0];
    saveClassItem(db, who(REP), item({ id: n, note: "Units 1 and 2" }));
    expect(alerts(RIYA)).toHaveLength(1);
    saveClassItem(db, who(REP), item({ id: n, due_on: addDays(day, 1) }));
    expect(alerts(RIYA).at(-1)).toMatch(/^New date for CT1: Operating Systems/);
    removeClassItem(db, who(REP), { id: n });
    expect(classItems(db, who(RIYA))).toEqual([]);
    expect(alerts(RIYA)).toHaveLength(3);
  });
  it("sorts by date, keeps two weeks of old ones, refuses a past date", () => {
    saveClassItem(db, who(REP), item({ title: "Later", due_on: addDays(day, 3) }));
    saveClassItem(db, who(REP), item({ title: "Sooner" }));
    expect(classItems(db, who(RIYA)).map(i => i.title)).toEqual(["Sooner", "Later"]);
    run(db, "update class_items set due_on = ? where title = 'Sooner'", addDays(todayIST(), -15));
    expect(classItems(db, who(RIYA)).map(i => i.title)).toEqual(["Later"]);
    expect(() => saveClassItem(db, who(REP), item({ due_on: addDays(todayIST(), -1) }))).toThrow(/later date/);
  });
  it("names the representative, except to someone they blocked, and finds the class chat", () => {
    expect(classDesk(db, who(RIYA))).toMatchObject({ chat: "class-cse-2", reps: [{ name: REP }] });
    run(db, "insert into blocks (user_id, blocked_id) values (?, ?)", id(REP), id(RIYA));
    expect(classDesk(db, who(RIYA)).reps).toEqual([]);
    expect(() => classDesk(db, who("Karan Singh"))).toThrow(/current students/);
    expect(classSubjects(who(RIYA)).length).toBeGreaterThan(3);
  });
});
