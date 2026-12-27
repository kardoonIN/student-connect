import { beforeEach, describe, expect, it } from "vitest";
import { channelFor } from "./chat";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, nowIST, todayIST } from "./format";
import * as h from "./hostel";
import { loadViewer } from "./permissions";

let db: DB, A: number, B: number;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const alerts = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ?", id(name)).map(n => n.text).join("\n");
const SEC = "Meera Joshi", MESS = "Farhan Khan", RIYA = "Riya Sharma", NEHA = "Neha Gupta", ARJUN = "Arjun Verma";
beforeEach(() => {
  db = openDb(":memory:");
  for (const t of ["hostel_members", "mess_menu", "mess_ratings", "hostel_issues", "notifications"]) run(db, `delete from ${t}`);
  run(db, "delete from roles where hostel_id is not null");
  [A, B] = ["kaveri", "yamuna"].map(s => h.hostelBySlug(db, s)!.id);
  run(db, "insert into roles (user_id, role, hostel_id) values (?, 'mess_secretary', ?), (?, 'mess_member', ?), (?, 'mess_secretary', ?)", id(SEC), A, id(MESS), A, id("Rohan Das"), B);
});
const join = (name: string) => { h.askToStay(db, who(name), { id: A }); h.decideStay(db, who(SEC), { person: id(name), answer: "yes" }); };
const chat = (name: string) => channelFor(db, who(name), "hostel-kaveri")?.slug;

describe("who gets in", () => {
  it("asking alone opens nothing; the hostel's own secretary confirms, and the chat opens till the year ends", () => {
    h.askToStay(db, who(RIYA), { id: A });
    expect(who(RIYA).hostel).toBeNull();
    expect(chat(RIYA)).toBeUndefined();
    expect(() => h.weekMenu(db, who(RIYA), A)).toThrow(/live in this hostel/);
    expect(() => h.issues(db, who(RIYA), A)).toThrow(/live in this hostel/);
    expect(alerts(SEC)).toMatch(/Riya Sharma asks to join/);
    h.decideStay(db, who(SEC), { person: id(RIYA), answer: "yes" });
    expect(chat(RIYA)).toBe("hostel-kaveri");
    expect(h.myStay(db, who(RIYA))).toMatchObject({ status: "in", until: h.yearEnd() });
    expect(h.weekMenu(db, who(RIYA), A)).toHaveLength(7);
    expect(() => h.weekMenu(db, who(RIYA), B)).toThrow(/live in this hostel/);
  });
  it("nobody else can confirm, see who asks, or see who lives there", () => {
    h.askToStay(db, who(RIYA), { id: A }); join(NEHA);
    for (const name of [RIYA, NEHA, MESS, "Rohan Das", "Aditi Rao", "Mohit Saxena", "Pooja Yadav"]) {
      expect(() => h.waitingToJoin(db, who(name), A), name).toThrow(/secretary/);
      expect(() => h.residents(db, who(name), A), name).toThrow(/secretary/);
      expect(() => h.decideStay(db, who(name), { person: id(RIYA), answer: "yes" }), name).toThrow(/Only this hostel's secretary/);
      expect(() => h.removeResident(db, who(name), { person: id(NEHA) }), name).toThrow(/Only this hostel's secretary/);
      // The same words for a person who lives nowhere, so the answer gives nothing away.
      expect(() => h.removeResident(db, who(name), { person: id("Karan Singh") }), name).toThrow(/Only this hostel's secretary/);
    }
    expect(() => h.residents(db, null, A)).toThrow();
    expect(h.waitingToJoin(db, who(SEC), A).map(p => p.name)).toEqual([RIYA]);
    expect(h.residents(db, who(SEC), A).map(p => p.name)).toEqual([NEHA]);
  });
  it("the council sees numbers and no names, and the log does not name the person", () => {
    h.askToStay(db, who(RIYA), { id: A }); join(NEHA);
    const rows = h.hostelNumbers(db, who("Aditi Rao"));
    expect(rows.find(r => r.id === A)).toMatchObject({ living: 1, waiting: 1, secretary: true });
    expect(JSON.stringify(rows)).not.toMatch(/Riya|Neha/);
    for (const name of [RIYA, SEC]) expect(() => h.hostelNumbers(db, who(name))).toThrow(/council/);
    h.removeResident(db, who(SEC), { person: id(NEHA) });
    const log = all<{ target: string; detail: string }>(db, "select target, detail from audit_log where action like '%hostel%'");
    expect(log.length).toBeGreaterThan(1);
    expect(log.every(l => l.target === `hostel ${A}` && !/Neha/.test(l.detail))).toBe(true);
  });
  it("one hostel at a time, only for confirmed students, and leaving closes everything at once", () => {
    join(RIYA);
    expect(() => h.askToStay(db, who(RIYA), { id: B })).toThrow(/Leave it first/);
    expect(() => h.askToStay(db, who("Pooja Yadav"), { id: A })).toThrow(/confirm your account/);
    expect(() => h.askToStay(db, who("Karan Singh"), { id: A })).toThrow(/current students/);
    h.leaveHostel(db, who(RIYA));
    expect(chat(RIYA)).toBeUndefined();
    expect(h.residents(db, who(SEC), A)).toEqual([]);
    h.askToStay(db, who(RIYA), { id: B });
    expect(() => h.decideStay(db, who(SEC), { person: id(RIYA), answer: "yes" })).toThrow(/Only this hostel's secretary/);
    h.decideStay(db, who("Rohan Das"), { person: id(RIYA), answer: "yes" });
    expect(who(RIYA).hostel).toBe(B);
  });
  it("a stay ends on its last day and has to be asked for again; a refused or removed person has nothing", () => {
    join(RIYA);
    run(db, "update hostel_members set until = ?", addDays(todayIST(), -2));
    expect(h.myStay(db, who(RIYA))!.status).toBe("ended");
    expect(chat(RIYA)).toBeUndefined();
    expect(h.residents(db, who(SEC), A)).toEqual([]);
    h.askToStay(db, who(RIYA), { id: A });
    h.decideStay(db, who(SEC), { person: id(RIYA), answer: "no" });
    expect(chat(RIYA)).toBeUndefined();
    join(RIYA); h.removeResident(db, who(SEC), { person: id(RIYA) });
    expect(chat(RIYA)).toBeUndefined();
    expect(() => h.decideStay(db, who(SEC), { person: id(RIYA), answer: "yes" })).toThrow(/no longer waiting/);
  });
  it("a secretary joins their own hostel with the post, not another one, and can't decide about themselves", () => {
    h.askToStay(db, who(SEC), { id: A });
    expect(who(SEC).hostel).toBe(A);
    expect(() => h.removeResident(db, who(SEC), { person: id(SEC) })).toThrow(/Someone else/);
    h.askToStay(db, who("Rohan Das"), { id: A });
    expect(who("Rohan Das").hostel).toBeNull();
    h.askToStay(db, who(MESS), { id: A });
    expect(who(MESS).hostel).toBeNull();
  });
  it("suspended people drop out of the lists", () => {
    join(RIYA); h.askToStay(db, who(NEHA), { id: A });
    run(db, "update users set suspended = 1 where id in (?, ?)", id(RIYA), id(NEHA));
    expect(h.residents(db, who(SEC), A)).toEqual([]);
    expect(h.waitingToJoin(db, who(SEC), A)).toEqual([]);
    expect(who(RIYA).hostel).toBeNull();
  });
  it("knows when the year ends", () => {
    expect(h.yearEnd("2026-12-24")).toBe("2027-06-30");
    expect(h.yearEnd("2027-05-31")).toBe("2027-06-30");
    expect(h.yearEnd("2027-06-20")).toBe("2028-06-30");
    expect(h.weekday("2026-12-24")).toBe(3); // Thursday
  });
});

describe("mess", () => {
  const today = () => h.weekday(todayIST());
  it("the mess team writes the menu, for its own hostel only", () => {
    const menu = { id: A, [`${today()}-dinner`]: "Dal, Roti", "dinner-from": "19:30", "dinner-to": "21:30" };
    for (const name of [RIYA, "Rohan Das", "Aditi Rao"]) expect(() => h.saveMenu(db, who(name), menu), name).toThrow(/mess team/);
    expect(() => h.saveMenu(db, who(MESS), { ...menu, id: B })).toThrow(/mess team/);
    h.saveMenu(db, who(MESS), menu);
    expect(h.weekMenu(db, who(MESS), A)[today()]).toEqual({ dinner: "Dal, Roti" });
    expect(h.messTimes(h.hostelBySlug(db, "kaveri")!)).toEqual({ dinner: ["19:30", "21:30"] });
    expect(() => h.saveMenu(db, who(MESS), { ...menu, "dinner-to": "18:00" })).toThrow(/later end time/);
    h.saveMenu(db, who(SEC), { id: A, "0-lunch": "Rajma" });
    expect(h.weekMenu(db, who(MESS), A)).toEqual([{ lunch: "Rajma" }, {}, {}, {}, {}, {}, {}]);
  });
  it("one rating per meal per day, only by residents; the mess team reads stars and notes without names", () => {
    h.saveMenu(db, who(MESS), { id: A, [`${today()}-lunch`]: "Rajma" });
    join(RIYA); join(NEHA);
    expect(() => h.rateMeal(db, who(ARJUN), { meal: "lunch", stars: 5 })).toThrow(/live in the hostel/);
    expect(() => h.rateMeal(db, who(MESS), { meal: "lunch", stars: 5 })).toThrow(/live in the hostel/);
    expect(() => h.rateMeal(db, who(RIYA), { meal: "dinner", stars: 5 })).toThrow(/not on today/);
    expect(() => h.rateMeal(db, who(RIYA), { meal: "lunch", stars: 9 })).toThrow();
    h.rateMeal(db, who(RIYA), { meal: "lunch", stars: 1, note: "Too salty" });
    h.rateMeal(db, who(RIYA), { meal: "lunch", stars: 2, note: "Too salty" });
    h.rateMeal(db, who(NEHA), { meal: "lunch", stars: 5 });
    expect(h.ratingsToday(db, who(RIYA), A)).toEqual([{ meal: "lunch", n: 2, avg: 3.5, mine: 2, note: "Too salty" }]);
    expect(() => h.ratingsToday(db, who(ARJUN), A)).toThrow(/live in this hostel/);
    for (const name of [RIYA, "Rohan Das", "Aditi Rao"]) expect(() => h.messRatings(db, who(name), A), name).toThrow(/mess team/);
    const read = h.messRatings(db, who(MESS), A);
    expect(read).toEqual({ meals: [{ day: todayIST(), meal: "lunch", n: 2, avg: 3.5 }], notes: [{ day: todayIST(), meal: "lunch", stars: 2, note: "Too salty" }] });
  });
  it("shows the meal that is on, then the next one", () => {
    const t: h.Times = { breakfast: ["07:30", "09:30"], lunch: ["12:30", "14:30"], snacks: ["17:00", "18:00"], dinner: ["19:30", "21:30"] }, at = (c: string) => h.mealNow(t, `2026-12-24T${c}`);
    expect(at("08:00")).toEqual({ meal: "breakfast", state: "on" });
    expect(at("10:00")).toEqual({ meal: "lunch", state: "next" });
    expect(at("23:00")).toEqual({ meal: "dinner", state: "" });
    expect(h.mealNow({}, "2026-12-24T13:00")).toEqual({ meal: "lunch", state: "" });
    expect(h.mealNow({}, nowIST()).state).toBe("");
  });
});

describe("issues", () => {
  const leak = { kind: "Water", place: "Second floor washroom", text: "A tap does not stop." };
  it("only residents report and vote; only the secretary answers and sees who reported", () => {
    join(RIYA); join(NEHA);
    expect(() => h.reportIssue(db, who(ARJUN), leak)).toThrow(/live in the hostel/);
    h.reportIssue(db, who(RIYA), leak);
    const [i] = h.issues(db, who(NEHA), A);
    expect(i).toMatchObject({ votes: 0, mine: 0, reporter: null });
    expect(JSON.stringify(i)).not.toMatch(/user_id|Riya/);
    expect(h.issues(db, who(SEC), A)[0].reporter).toBe(RIYA);
    for (const name of [ARJUN, "Rohan Das", "Aditi Rao", MESS]) {
      expect(() => h.issues(db, who(name), A), name).toThrow(/live in this hostel/);
      expect(() => h.sameIssue(db, who(name), { id: i.id }), name).toThrow(/live in this hostel/);
      expect(() => h.answerIssue(db, who(name), { id: i.id, status: "done" }), name).toThrow(/Only this hostel's secretary/);
      expect(() => h.removeIssue(db, who(name), { id: i.id }), name).toThrow(/Only the person who reported/);
    }
    expect(() => h.answerIssue(db, who(RIYA), { id: i.id, status: "done" })).toThrow(/Only this hostel's secretary/);
    expect(() => h.removeIssue(db, who(NEHA), { id: i.id })).toThrow(/Only the person who reported/);
    expect(() => h.sameIssue(db, who(RIYA), { id: i.id })).toThrow(/yourself/);
    h.sameIssue(db, who(NEHA), { id: i.id });
    expect(h.issues(db, who(NEHA), A)[0]).toMatchObject({ votes: 1, voted: 1 });
    h.answerIssue(db, who(SEC), { id: i.id, status: "working", reply: "Plumber comes tomorrow." });
    expect(alerts(RIYA)).toMatch(/being fixed. Plumber comes tomorrow/);
    h.removeIssue(db, who(RIYA), { id: i.id });
    expect(h.issues(db, who(SEC), A)).toEqual([]);
  });
  it("refuses room numbers and more than five open issues", () => {
    join(RIYA);
    for (const text of ["Fan broken in room 214", "Room no. 12 has no light", "see Room B-7 please"]) expect(() => h.reportIssue(db, who(RIYA), { ...leak, text }), text).toThrow(/room numbers/);
    expect(() => h.reportIssue(db, who(RIYA), { ...leak, place: "Room 9" })).toThrow(/room numbers/);
    h.reportIssue(db, who(RIYA), { ...leak, place: "Common room", text: "2 lights are off" });
    for (let n = 0; n < 4; n++) h.reportIssue(db, who(RIYA), leak);
    expect(() => h.reportIssue(db, who(RIYA), leak)).toThrow(/5 open issues/);
  });
  it("only the secretary edits the hostel page", () => {
    for (const name of [RIYA, MESS, "Rohan Das", "Aditi Rao"]) expect(() => h.saveFacts(db, who(name), { id: A, about: "x", rules: "" }), name).toThrow(/secretary/);
    h.saveFacts(db, who(SEC), { id: A, about: "Near the main gate.", rules: "" });
    expect(h.hostelBySlug(db, "kaveri")!.about).toBe("Near the main gate.");
  });
});
