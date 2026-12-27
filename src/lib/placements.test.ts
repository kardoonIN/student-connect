import { beforeEach, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { addFlag, decideFlag } from "./flags";
import { blockPerson, eraseAccount, exportData, findPerson } from "./people";
import { loadViewer } from "./permissions";
import { BTECH, BY_BRANCH, COMPANIES, LATEST, officialCompanies, SESSIONS, SOURCES } from "./placement-facts";
import * as p from "./placements";
import { searchAll } from "./search";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const share = (name: string, o = {}) => p.savePlacement(db, who(name), { kind: "job", company: "Acme", role: "Engineer", year: "2025", way: "campus", pay: "6.5", ...o });
const seen = (name: string, f = {}) => p.sharedPlacements(db, who(name), f).map(x => x.company);
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from placements"); });

it("the official figures agree with each other", () => {
  expect(BY_BRANCH.reduce((n, [, placed]) => n + placed, 0)).toBe(LATEST.placed);
  expect(SESSIONS[0]).toMatchObject({ session: LATEST.session, offers: LATEST.placed, highest: LATEST.highest, average: LATEST.average });
  expect(COMPANIES.latest.rows[0][2]).toBe(`${LATEST.highest} LPA`);
  for (const y of BTECH) expect(y.placed, y.session).toBeLessThan(y.graduated);
  for (const s of SOURCES) expect(s.href).toMatch(/^https:\/\//);
  expect(officialCompanies("softw")).toEqual([{ company: "Sample Software", set: "latest", line: "2024-25: up to 20 LPA" }]); expect(officialCompanies("s")).toEqual([]);
});
it("shows shared offers to confirmed people only, newest year first, by words and branch", () => {
  const a = share("Karan Singh"); share("Dev Mishra", { company: "Beta", year: "2024" });
  expect(seen("Arjun Verma")).toEqual(["Acme", "Beta"]); expect(seen("Arjun Verma", { q: "bet" })).toEqual(["Beta"]); expect(seen("Arjun Verma", { q: "%" })).toEqual([]);
  expect(seen("Arjun Verma", { branch: who("Karan Singh").user.branch })).toContain("Acme"); expect(seen("Arjun Verma", { branch: "MBA" })).toEqual([]);
  for (const v of [null, who("Pooja Yadav")]) { expect(p.sharedPlacements(db, v)).toEqual([]); expect(p.getPlacement(db, v, a)).toBeNull(); expect(searchAll(db, v, "Acme")!.placements).toEqual([]); }
  expect(() => share("Pooja Yadav")).toThrow(/confirm your account/); expect(searchAll(db, who("Arjun Verma"), "Acme")!.placements).toHaveLength(1);
});
it("keeps pay in the right unit, and lets people leave it out", () => {
  const pay = (o: object) => p.payText(p.getPlacement(db, who("Karan Singh"), share("Karan Singh", o))!);
  expect([pay({}), pay({ pay: "12.35" }), pay({ pay: "" }), pay({ kind: "intern", pay: "25000" })]).toEqual(["6.5 LPA", "12.35 LPA", "", "₹25,000 a month"]);
  for (const bad of ["0", "-5", "650000", "6,5", "abc"]) expect(() => share("Karan Singh", { pay: bad }), bad).toThrow(/lakh a year/);
  for (const bad of ["12.5", "0000", "15"]) expect(() => share("Karan Singh", { kind: "intern", pay: bad }), bad).toThrow(/whole rupees/);
  expect(() => share("Karan Singh", { year: "2999" })).toThrow(/future/);
});
it("only the person who shared it changes or removes it", () => {
  const a = share("Karan Singh");
  for (const name of ["Riya Sharma", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) {
    expect(() => share(name, { id: a, company: "Changed" }), name).toThrow(); expect(() => p.removePlacement(db, who(name), { id: a }), name).toThrow(/shared this/);
  }
  expect(share("Karan Singh", { id: a, company: "Acme India" })).toBe(a); expect(seen("Arjun Verma")).toEqual(["Acme India"]);
  p.removePlacement(db, who("Karan Singh"), { id: a }); expect(seen("Karan Singh")).toEqual([]);
});
it("hides offers of blocked and suspended people", () => {
  const a = share("Karan Singh"), f = new FormData(); f.set("id", String(id("Riya Sharma"))); blockPerson(db, who("Karan Singh"), f);
  expect(seen("Riya Sharma")).toEqual([]); expect(p.getPlacement(db, who("Riya Sharma"), a)).toBeNull(); expect(seen("Arjun Verma")).toEqual(["Acme"]);
  run(db, "update users set suspended = 1 where name = 'Karan Singh'"); expect(seen("Arjun Verma")).toEqual([]);
});
it("can be reported and taken down, and does not come back by changing it", () => {
  const a = share("Karan Singh"); addFlag(db, who("Arjun Verma"), { kind: "placement", id: a, reason: "Fake account or false information" });
  expect(() => decideFlag(db, who("Arjun Verma"), "placement", a, true)).toThrow(); decideFlag(db, who("Mohit Saxena"), "placement", a, true);
  expect(seen("Arjun Verma")).toEqual([]); expect(() => share("Karan Singh", { id: a })).toThrow(/shared this/);
  expect(() => addFlag(db, who("Riya Sharma"), { kind: "placement", id: a, reason: "Spam or scam" })).toThrow(/no longer exists/);
});
it("goes with the account, is in its copy of data, and lets juniors reach the person", () => {
  run(db, "delete from messages"); run(db, "delete from listings"); run(db, "update users set listed = 0 where name = 'Nikhil Bansal'"); expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))).toBeNull();
  share("Nikhil Bansal"); expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))?.name).toBe("Nikhil Bansal");
  expect(exportData(db, who("Nikhil Bansal")).placements).toHaveLength(1); eraseAccount(db, id("Nikhil Bansal")); expect(one(db, "select count(*) n from placements")).toEqual({ n: 0 });
});
it("allows ten each", () => { for (let i = 0; i < p.MAX_SHARED; i++) share("Karan Singh"); expect(() => share("Karan Singh")).toThrow(/already shared/); });
