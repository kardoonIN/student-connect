import { beforeEach, expect, it } from "vitest";
import * as b from "./book";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, sessionStart, todayIST } from "./format";
import { exportData } from "./people";
import { loadViewer } from "./permissions";

let db: DB, club: number;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id, who = (name: string) => loadViewer(db, id(name))!;
const NEHA = "Neha Gupta", OUTSIDE = ["Dev Mishra", "Aditi Rao", "Sana Ali", "Platform Admin", "Arjun Verma", "Pooja Yadav"]; // another club's coordinator, the council, the admin, students
const add = (over = {}) => b.saveEntry(db, who(NEHA), { club, kind: "know", title: "Sound system", body: "Ask two weeks before.", ...over });
const first = () => b.book(db, who(NEHA), club)[0];
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from club_book"); club = one<{ id: number }>(db, "select id from clubs where slug = 'sargam'")!.id; });

it("is only for the club's own team, not even for the council", () => {
  add({ kind: "plan", month: "9", title: "Auditions" }); const e = first();
  for (const name of OUTSIDE) {
    const v = who(name);
    expect(() => b.book(db, v, club), name).toThrow(/team of this club/); expect(() => b.bookLine(db, v, club), name).toThrow();
    expect(() => b.tick(db, v, { id: e.id, on: "1" }), name).toThrow(/team of this club/);
    for (const change of [() => b.saveEntry(db, v, { club, kind: "know", title: "x" }), () => b.saveEntry(db, v, { club, id: e.id, kind: "know", title: "x" }), () => b.removeEntry(db, v, { id: e.id }), () => b.startBook(db, v, { club })]) expect(change, name).toThrow(/Only coordinators/);
  }
  expect(b.book(db, who(NEHA), club)).toMatchObject([{ title: "Auditions", month: 9, by: NEHA, done: 0 }]);
});
it("a helper of the team can read and tick, but not change it", () => {
  add({ kind: "plan", month: "9", title: "Auditions" });
  run(db, "delete from roles where user_id = ?", id("Arjun Verma")); run(db, "insert into roles (user_id, role, club_id, can) values (?, 'core', ?, '[\"posts\"]')", id("Arjun Verma"), club);
  const v = who("Arjun Verma"), e = b.book(db, v, club)[0];
  b.tick(db, v, { id: e.id, on: "1" }); expect(first().done).toBe(1);
  expect(() => b.removeEntry(db, v, { id: e.id })).toThrow(/Only coordinators/); expect(() => b.saveEntry(db, v, { club, kind: "know", title: "x" })).toThrow(/Only coordinators/);
});
it("can't change another club's entry by sending its number", () => {
  add(); const e = first(), robotics = one<{ id: number }>(db, "select id from clubs where slug = 'robotics'")!.id;
  expect(() => b.saveEntry(db, who("Dev Mishra"), { club: robotics, id: e.id, kind: "know", title: "Mine now" })).toThrow(/already removed/);
  expect(first().title).toBe("Sound system");
});
it("a tick lasts for one college year", () => {
  add({ kind: "plan", month: "9", title: "Auditions" }); b.tick(db, who(NEHA), { id: first().id, on: "1" }); expect(first().done).toBe(1);
  run(db, "update club_book set done_at = ?", `${addDays(sessionStart(), -1)} 10:00:00`); expect(first().done).toBe(0);
  add(); const tip = b.book(db, who(NEHA), club).find(e => e.kind === "know")!; expect(() => b.tick(db, who(NEHA), { id: tip.id, on: "1" })).toThrow(/plan/);
});
it("refuses phone numbers and half-filled entries", () => {
  for (const body of ["Call 9876543210", "+91 98765 43210", "98765-43210"]) expect(() => add({ body }), body).toThrow(/phone numbers/);
  expect(() => add({ title: "9876543210" })).toThrow(/phone/); expect(() => add({ title: " " })).toThrow(/title/); expect(() => add({ kind: "plan" })).toThrow(/month/); expect(() => add({ kind: "secret" })).toThrow();
  add({ body: "Hall 3, 26 February 2027, 5000 rupees" }); expect(first().body).toMatch(/5000/);
});
it("starts from a ready list once, in the order of the college year", () => {
  b.startBook(db, who(NEHA), { club }); const list = b.book(db, who(NEHA), club);
  expect(list).toHaveLength(b.STARTERS.length); expect(list.map(e => e.month)).toEqual([7, 7, 8, 9, 10, 1, 3, 5, 6]);
  expect(() => b.startBook(db, who(NEHA), { club })).toThrow(/already/);
});
it("the desk says what matters now", () => {
  const line = () => b.bookLine(db, who(NEHA), club), post = (set: string, day: string) => run(db, `update roles set ${set} = ? where user_id = ? and role = 'coordinator'`, day, id(NEHA)), T = todayIST();
  post("starts_at", addDays(T, -200)); expect(line()).toMatch(/for the people after you/);
  add({ kind: "plan", month: String(Number(T.slice(5, 7))), title: "Now" }); expect(line()).toMatch(/^1 job for /);
  b.tick(db, who(NEHA), { id: first().id, on: "1" }); expect(line()).toMatch(/who to ask/);
  post("starts_at", addDays(T, -5)); expect(line()).toMatch(/Start here/);
  post("ends_at", addDays(T, 20)); expect(line()).toMatch(/ends soon/);
});
it("removing is recorded, and what I wrote is in my copy of my data", () => {
  add(); expect(exportData(db, who(NEHA)).club_book).toHaveLength(1);
  b.removeEntry(db, who(NEHA), { id: first().id }); expect(b.book(db, who(NEHA), club)).toEqual([]);
  expect(all(db, "select action, detail from audit_log order by id desc limit 1")).toEqual([{ action: "Removed from handover book", detail: "Sound system" }]);
});
