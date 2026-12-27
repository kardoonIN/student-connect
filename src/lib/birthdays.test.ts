import { beforeEach, describe, expect, it } from "vitest";
import * as b from "./birthdays";
import { all, one, openDb, run, type DB } from "./db";
import { alerts } from "./alerts";
import { blockPerson } from "./people";
import { loadViewer } from "./permissions";

let db: DB;
beforeEach(() => { db = openDb(":memory:"); run(db, "update users set birthday = '', privacy = '{}'"); });
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const RIYA = "Riya Sharma", DEV = "Dev Mishra", NEHA = "Neha Gupta", GS = "Aditi Rao", POOJA = "Pooja Yadav";
const born = (name: string, day: string, audience?: string) => run(db, "update users set birthday = ?, privacy = ? where name = ?", day, audience ? JSON.stringify({ birthday: audience }) : "{}", name);
const form = (o: Record<string, unknown>) => { const f = new FormData(); for (const k in o) f.set(k, String(o[k])); return f; };
const TODAY = "2027-03-05";
const list = (name: string, today = TODAY) => b.comingBirthdays(db, who(name), 30, today).map(p => [p.name, p.day]);
const wish = (from: string, to: string, today = TODAY, text: string = b.WISHES[0]) => b.wish(db, who(from), form({ id: id(to), text }), today);

describe("which day", () => {
  it("keeps 29 February on 28 February in years without it", () => {
    expect([2027, 2028, 2100].map(y => b.birthdayIn("02-29", y))).toEqual(["2027-02-28", "2028-02-29", "2100-02-28"]);
    expect(b.nextBirthday("02-29", "2027-03-01")).toBe("2028-02-29");
    expect(b.nextBirthday("02-29", "2028-02-28")).toBe("2028-02-29");
  });
  it("reads as a day and a month", () => { expect([b.dayMonth("02-29"), b.dayMonth("03-14")]).toEqual(["29 February", "14 March"]); });
  it("goes over the end of the year", () => {
    expect(b.nextBirthday("01-02", "2027-12-31")).toBe("2028-01-02");
    born(DEV, "01-02", "everyone");
    expect(list(RIYA, "2027-12-31")).toEqual([[DEV, "2028-01-02"]]);
  });
});

describe("whose birthday I see", () => {
  it("only of people who chose me, today first, up to 30 days", () => {
    born(DEV, "03-05"); born(NEHA, "04-04", "everyone"); born("Arjun Verma", "04-05", "everyone"); born("Kavya Nair", "03-05", "everyone");
    expect(list(RIYA)).toEqual([["Kavya Nair", TODAY], [NEHA, "2027-04-04"]]);
    for (const n of [GS, "Platform Admin"]) expect(list(n).map(x => x[0]), n).not.toContain(DEV);
    expect(b.comingBirthdays(db, who(POOJA), 30, TODAY)).toEqual([]);
    expect(b.comingBirthdays(db, null, 30, TODAY)).toEqual([]);
    born(DEV, "03-05", "circle");
    expect(list(RIYA).map(x => x[0])).not.toContain(DEV);
    run(db, "insert into circle (owner_id, member_id) values (?, ?)", id(DEV), id(RIYA));
    expect(list(RIYA).map(x => x[0])).toContain(DEV);
  });
  it("leaves out blocked and suspended people", () => {
    born(DEV, "03-05", "everyone"); born(NEHA, "03-05", "everyone");
    blockPerson(db, who(DEV), form({ id: id(RIYA) }));
    run(db, "update users set suspended = 1 where name = ?", NEHA);
    expect(list(RIYA)).toEqual([]);
    expect(() => wish(RIYA, DEV)).toThrow(/can't send/);
  });
});

describe("wishes", () => {
  it("one per person and year, with a ready text, and an alert that says who", () => {
    born(DEV, "03-05", "everyone");
    wish(RIYA, DEV);
    expect(alerts(db, who(DEV))[0]).toMatchObject({ text: `${RIYA} wished you: ${b.WISHES[0]}`, link: "/birthdays" });
    expect(() => wish(RIYA, DEV)).toThrow(/already wished/);
    expect(b.comingBirthdays(db, who(RIYA), 30, TODAY)[0].wished).toBe(1);
    wish(RIYA, DEV, "2028-03-05");
    expect(() => wish(NEHA, DEV, TODAY, "Buy my notes")).toThrow(/Choose a wish/);
    expect(b.wishesForMe(db, who(DEV), TODAY)!.map(p => p.name)).toEqual([RIYA]);
    expect(b.wishesForMe(db, who(DEV), "2027-03-06")).toBeNull();
  });
  it("are refused on another day, for a hidden birthday, for oneself, and before the council's yes", () => {
    born(DEV, "03-06", "everyone"); born(NEHA, "03-05"); born(RIYA, "03-05", "everyone");
    for (const [from, to] of [[RIYA, DEV], [RIYA, NEHA], [RIYA, RIYA]]) expect(() => wish(from, to), to).toThrow(/can't send/);
    expect(() => wish(POOJA, RIYA)).toThrow(/confirm/);
    expect(all(db, "select 1 from birthday_wishes where to_id in (?, ?, ?)", id(DEV), id(NEHA), id(RIYA))).toEqual([]);
  });
  it("come from the app once a year, even if nobody else may know", () => {
    born(DEV, "03-05", "me");
    const mine = () => alerts(db, who(DEV)).filter(n => /Student Connect wishes/.test(n.text)).length;
    expect(b.wishFromApp(db, who(DEV), "2027-03-04")).toBe(false);
    expect(b.wishFromApp(db, who(DEV), TODAY)).toBe(true);
    expect(b.wishFromApp(db, who(DEV), TODAY)).toBe(true); // not closed yet
    expect(mine()).toBe(1);
    b.wishSeen(db, who(DEV), TODAY);
    expect(b.wishFromApp(db, who(DEV), TODAY)).toBe(false);
    expect(b.wishFromApp(db, who(DEV), "2028-03-05")).toBe(true);
    expect(b.wishFromApp(db, who(RIYA), TODAY)).toBe(false);
    b.wishSeen(db, who(RIYA), TODAY); // not their day, so nothing is used up
    expect(who(RIYA).user.wished_year).toBe(0);
  });
});
