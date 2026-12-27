import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";
import { myWeek } from "./today";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const week = (name: string) => myWeek(db, loadViewer(db, id(name))!);
beforeEach(() => { db = openDb(":memory:"); });

describe("my week", () => {
  it("shows my own things in order, and nothing to someone who isn't confirmed", () => {
    const mine = week("Riya Sharma");
    expect(mine.map(r => r.href)).toEqual(expect.arrayContaining(["/class", expect.stringMatching(/^\/journeys\/\d+$/)]));
    const days = mine.filter(r => !r.now).map(r => r.on);
    expect(days).toEqual([...days].sort());
    expect(days.every(d => d >= todayIST() && d <= addDays(todayIST(), 7))).toBe(true);
    expect(week("Pooja Yadav")).toEqual([]);
  });
  it("adds an event only after I say yes", () => {
    const e = Number(run(db, "insert into events (title, about, venue, starts_at, ends_at, status, created_by) values ('Talk', 'x', '[Hall to confirm]', ?, ?, 'approved', 4)", `${addDays(todayIST(), 1)}T17:00`, `${addDays(todayIST(), 1)}T18:00`).lastInsertRowid);
    expect(week("Riya Sharma").some(r => r.key === `e${e}`)).toBe(false);
    run(db, "insert into rsvps (event_id, user_id) values (?, ?)", e, id("Riya Sharma"));
    expect(week("Riya Sharma").find(r => r.key === `e${e}`)).toMatchObject({ when: "Tomorrow, 5:00 pm", text: "Talk" });
  });
  it("never shows another class's dates, another hostel's food, or a journey I am not in", () => {
    const other = week("Harsh Pandey").map(r => r.key), mine = week("Riya Sharma");
    const trips = all<{ id: number }>(db, "select p.id from plans p where p.created_by != ? and not exists (select 1 from plan_members m where m.plan_id = p.id and m.user_id = ?)", id("Riya Sharma"), id("Riya Sharma")).map(p => `p${p.id}`);
    expect(trips.length).toBeGreaterThan(0);
    expect(mine.some(r => trips.includes(r.key))).toBe(false);
    run(db, "update users set branch = 'ME' where id = ?", id("Harsh Pandey"));
    expect(week("Harsh Pandey").some(r => r.href === "/class")).toBe(false);
    run(db, "delete from hostel_members where user_id = ?", id("Harsh Pandey"));
    expect(week("Harsh Pandey").some(r => r.key === "meal")).toBe(false);
    expect(other).toBeDefined();
  });
});
