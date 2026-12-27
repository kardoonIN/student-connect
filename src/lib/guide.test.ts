import { beforeEach, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { firstChat, followClubs, guide, passOver, saveInterests } from "./guide";
import { askToStay } from "./hostel";
import { loadViewer } from "./permissions";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const form = (name: string, ...values: string[]) => { const f = new FormData(); values.forEach(x => f.append(name, x)); return f; };
const fresh = (name: string) => { const { id } = who(name).user; run(db, "update users set interests = '[]', city = '', guide = '' where id = ?", id); for (const t of ["follows", "hostel_members", "roles"]) run(db, `delete from ${t} where user_id = ?`, id); };
beforeEach(() => { db = openDb(":memory:"); });

it("goes through five steps, and each one is done by doing it", () => {
  fresh("Arjun Verma");
  const at = () => guide(db, who("Arjun Verma"));
  expect([at().next, at().count, at().steps.length]).toEqual(["interests", 0, 5]);
  saveInterests(db, who("Arjun Verma"), form("interests", "Music", "Coding"));
  expect(at().next).toBe("city");
  run(db, "update users set city = 'Kanpur' where name = 'Arjun Verma'");
  expect(at().next).toBe("clubs");
  followClubs(db, who("Arjun Verma"), form("club", "1", "2"));
  expect(at().next).toBe("hostel");
  askToStay(db, who("Arjun Verma"), { id: 1 });
  expect(at().next).toBe("class");
  passOver(db, who("Arjun Verma"), "class");
  expect([at().next, at().show, at().count]).toEqual([null, false, 5]);
});
it("a skipped step counts as done, and hiding the guide keeps it off Home", () => {
  fresh("Arjun Verma");
  passOver(db, who("Arjun Verma"), "interests"); passOver(db, who("Arjun Verma"), "city");
  expect(guide(db, who("Arjun Verma"))).toMatchObject({ next: "clubs", count: 2, show: true });
  passOver(db, who("Arjun Verma"), "all");
  expect(guide(db, who("Arjun Verma")).show).toBe(false);
  expect(() => passOver(db, who("Arjun Verma"), "admin")).toThrow(/Choose a step/);
});
it("someone who waits for the council can do three steps, and the rest open later", () => {
  const name = one<{ name: string }>(db, "select name from users where verified = 0 and suspended = 0 and kind = 'student'")!.name;
  fresh(name);
  for (const s of ["interests", "city", "clubs"]) passOver(db, who(name), s);
  expect(guide(db, who(name))).toMatchObject({ next: null, waiting: true, show: false });
  run(db, "update users set verified = 1 where name = ?", name);
  expect(guide(db, who(name))).toMatchObject({ next: "hostel", show: true });
});
it("alumni get no hostel step and meet in the alumni chat, students in their class chat", () => {
  expect(guide(db, who("Karan Singh")).steps.map(s => s.key)).toEqual(["interests", "city", "clubs", "class"]);
  expect(firstChat(db, who("Karan Singh"))).toBe("alumni");
  expect(firstChat(db, who("Arjun Verma"))).toMatch(/^class-/);
});
it("refuses wrong choices and suspended people", () => {
  const v = who("Arjun Verma");
  expect(() => saveInterests(db, v, form("interests"))).toThrow(/at least one/);
  expect(() => saveInterests(db, v, form("interests", "Hacking banks"))).toThrow();
  expect(() => followClubs(db, v, form("club"))).toThrow(/at least one/);
  expect(() => followClubs(db, v, form("club", "99999"))).toThrow();
  run(db, "update users set suspended = 1 where name = 'Arjun Verma'");
  expect(() => saveInterests(db, who("Arjun Verma"), form("interests", "Music"))).toThrow(/suspended/);
  expect(guide(db, who("Arjun Verma")).show).toBe(false);
});
