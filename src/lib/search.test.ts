import { beforeEach, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { loadViewer } from "./permissions";
import { searchAll } from "./search";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id);
beforeEach(() => { db = openDb(":memory:"); });

it("finds clubs by what they do, and papers and teams", () => {
  const r = searchAll(db, who("Riya Sharma"), "photography")!;
  expect(r.clubs.map(c => c.slug)).toContain("shutter");
  expect(searchAll(db, null, "data struct")!.papers).toEqual([{ subject: "Data Structures", n: 2 }]);
  expect(searchAll(db, who("Karan Singh"), "hackathon")!.teams).toHaveLength(1);
});
it("keeps people hidden from signed-out and unconfirmed visitors, and leaks no email", () => {
  expect(searchAll(db, null, "arjun")!.people).toEqual([]);
  expect(searchAll(db, who("Pooja Yadav"), "arjun")!.people).toEqual([]);
  expect(JSON.stringify(searchAll(db, who("Riya Sharma"), "arjun"))).not.toMatch(/@/);
});
it("never finds waiting events, pending papers or clubs that are not live", () => {
  expect(searchAll(db, who("Riya Sharma"), "line follower")!.events).toEqual([]);
  expect(searchAll(db, who("Arjun Verma"), "thermodynamics")!.papers).toEqual([]);
  run(db, "update clubs set status = 'pending' where slug = 'shutter'");
  expect(searchAll(db, null, "shutter")!.clubs).toEqual([]);
});
it("ignores one letter and treats % as text", () => {
  expect(searchAll(db, null, "a")).toBeNull();
  expect(searchAll(db, null, "%%")!.clubs).toEqual([]);
});
it("finds journeys, outings and things to pass on, only for people who may see them, and never by a private detail", () => {
  const plans = (name: string, q: string) => searchAll(db, who(name), q)!.plans.map(p => p.kind);
  expect(plans("Riya Sharma", "kanpur")).toContain("journey");
  run(db, "update plans set meet = 'Behind the banyan', number = 'Zebra Express' where kind = 'journey'");
  for (const q of ["banyan", "zebra"]) expect(plans("Riya Sharma", q)).toEqual([]);
  const item = one<{ title: string }>(db, "select title from listings where status = 'open' limit 1")!.title.replace("[Sample] ", "");
  expect(searchAll(db, who("Riya Sharma"), item)!.listings).toHaveLength(1);
  for (const v of [null, who("Pooja Yadav")]) expect(searchAll(db, v, "kanpur")!.plans.length + searchAll(db, v, item)!.listings.length).toBe(0);
  run(db, "update plans set women_only = 1 where kind = 'journey'");
  expect(plans("Arjun Verma", "kanpur")).toEqual([]);
});
