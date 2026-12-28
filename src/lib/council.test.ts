import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccount } from "./people";
import { clashes } from "./clashes";
import * as c from "./council";
import { all, one, openDb, run, type DB, type Event } from "./db";
import { createEvent } from "./events";
import { addDays, todayIST } from "./format";
import { councilCounts } from "./home";
import { isVerified, loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const GS = "Aditi Rao", TECH = "Tara Srivastava", JS = "Mohit Saxena", RIYA = "Riya Sharma", DEV = "Dev Mishra", POOJA = "Pooja Yadav";
const NO = /permission|Only the General Secretary/;
const yes = { decision: "yes" }, no = { decision: "no", note: "Not clear" };
const told = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? order by id", id(name)).map(n => n.text).join(" | ");
const event = (title: string) => one<Event>(db, "select * from events where title like ?", `%${title}%`)!;
const paper = () => one<{ id: number }>(db, "select id from papers where subject = 'Thermodynamics'")!.id;
beforeEach(() => { db = openDb(":memory:"); });

describe("who may use the council pages", () => {
  const everything = (v: ReturnType<typeof who>): [string, () => unknown][] => [
    ["read accounts", () => c.waitingPeople(db, v)],
    ["find people", () => c.findPeople(db, v, "Riya")],
    ["read events", () => c.pendingEvents(db, v)],
    ["read papers", () => c.pendingPapers(db, v)],
    ["read reports", () => c.openReports(db, v)],
    ["read new clubs", () => c.pendingClubs(db, v)],
    ["read the record", () => c.auditRows(db, v)],
    ["confirm an account", () => c.decideAccount(db, v, { id: id(POOJA), ...yes })],
    ["suspend", () => c.setSuspended(db, v, { id: id(POOJA), suspend: "1", note: "Testing" })],
    ["approve an event", () => c.decideEvent(db, v, { id: event("Line follower").id, ...yes })],
    ["approve a paper", () => c.decidePaper(db, v, { id: paper(), ...yes })],
  ];
  it("refuses a student, a coordinator, an unconfirmed and a suspended person everywhere", () => {
    run(db, "update users set suspended = 1 where name = 'Sana Ali'");
    for (const name of [RIYA, DEV, POOJA, "Sana Ali"])
      for (const [what, go] of everything(who(name))) expect(go, `${name}: ${what}`).toThrow(NO);
  });
  it("refuses a Joint Secretary finding people, suspending and the record", () => {
    const refused = everything(who(JS)).filter(([, go]) => { try { go(); return false; } catch { return true; } }).map(([what]) => what);
    expect(refused).toEqual(["find people", "read the record", "suspend"]);
  });
});

describe("accounts", () => {
  it("confirms once, tells the person and records it", () => {
    expect(c.decideAccount(db, who(JS), { id: id(POOJA), ...yes })).toBe("Pooja Yadav is confirmed.");
    expect(isVerified(who(POOJA))).toBe(true);
    expect(told(POOJA)).toMatch(/confirmed/);
    expect(c.auditRows(db, who(GS))[0]).toMatchObject({ actor: JS, action: "Confirmed account", target: POOJA });
    expect(() => c.decideAccount(db, who(GS), { id: id(POOJA), ...no })).toThrow(/already decided/);
  });
  it("never shows or confirms someone who has not proved their email", () => {
    run(db, "update users set email_ok = 0, phone = '+919876543210' where name = ?", POOJA);
    expect(c.waitingPeople(db, who(JS))).toEqual([]);
    expect(() => c.decideAccount(db, who(GS), { id: id(POOJA), ...yes })).toThrow(/code from their email/);
    run(db, "update users set verified = 1 where name = ?", POOJA);
    expect(isVerified(who(POOJA))).toBe(false);
    run(db, "update users set verified = 0, email_ok = 1 where name = ?", POOJA);
    expect(c.waitingPeople(db, who(JS))[0]).toMatchObject({ name: POOJA, phone: "+919876543210" });
    expect(JSON.stringify(c.findPeople(db, who(GS), "a"))).not.toMatch(/phone|\+91/);
  });
  it("needs a reason to reject", () => {
    expect(() => c.decideAccount(db, who(JS), { id: id(POOJA), decision: "no", note: " " })).toThrow(/reason/);
    c.decideAccount(db, who(JS), { id: id(POOJA), ...no });
    expect(c.waitingPeople(db, who(JS))).toEqual([]);
    expect(told(POOJA)).toMatch(/Not clear/);
  });
  it("the General Secretary cannot suspend the platform admin", () => {
    expect(() => c.setSuspended(db, who(GS), { id: id("Platform Admin"), suspend: "1", note: "Testing" })).toThrow(/platform admin/);
    for (const name of ["Tara Srivastava", "Mohit Saxena"]) expect(() => c.setSuspended(db, who(GS), { id: id(name), suspend: "1", note: "Testing" }), name).toThrow(/platform admin/);
  });
  it("a deleted account is never found or opened again", () => {
    const gone = id(RIYA), f = new FormData(); f.set("confirm", "DELETE");
    deleteAccount(db, who(RIYA), f);
    for (const by of [GS, "Platform Admin"]) {
      expect(c.findPeople(db, who(by), "Deleted")).toEqual([]);
      expect(() => c.setSuspended(db, who(by), { id: gone, suspend: "0", note: "Testing" })).toThrow(/does not exist/);
      expect(() => c.decideAccount(db, who(by), { id: gone, decision: "yes" })).toThrow();
    }
  });
  it("nobody confirms or suspends their own account", () => {
    expect(() => c.decideAccount(db, who(JS), { id: id(JS), ...yes })).toThrow(/Someone else/);
    expect(() => c.setSuspended(db, who(GS), { id: id(GS), suspend: "1", note: "Testing" })).toThrow(/your own/);
  });
  it("suspending ends the person's sessions, and restoring gives the account back", () => {
    for (const [t, name] of [["a", RIYA], ["b", RIYA], ["c", DEV]]) run(db, "insert into sessions (token, user_id, expires_at) values (?, ?, '2999-01-01')", t, id(name));
    const change = (suspend: string) => c.setSuspended(db, who(GS), { id: id(RIYA), suspend, note: "Abuse in chat" });
    expect(() => c.setSuspended(db, who(GS), { id: id(RIYA), suspend: "1", note: "" })).toThrow(/reason/);
    change("1");
    expect(all(db, "select token from sessions")).toEqual([{ token: "c" }]);
    expect(isVerified(who(RIYA))).toBe(false);
    expect(() => change("1")).toThrow(/already suspended/);
    change("0");
    expect(isVerified(who(RIYA))).toBe(true);
    expect(() => change("0")).toThrow(/not suspended/);
  });
  it("finds confirmed people by name and never returns an email", () => {
    expect(c.findPeople(db, who(GS), "riya").map(p => p.name)).toEqual([RIYA]);
    expect(c.findPeople(db, who(GS), "Pooja")).toEqual([]);
    expect(c.findPeople(db, who(GS), "%%")).toEqual([]);
    expect(JSON.stringify(c.findPeople(db, who(GS), "ri"))).not.toContain("@");
  });
});

describe("events", () => {
  it.each([
    ["2026-12-27T18:29:00Z", "9 January 2027"],
    ["2026-12-27T18:31:00Z", "10 January 2027"],
    ["2029-12-30T19:00:00Z", "13 January 2030"],
  ])("approves once, and tells the creator and the club's followers (seeded at %s)", (now, date) => {
    // Sample event dates are relative to the IST day when the database opens.
    db.close();
    vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
    try {
      db = openDb(":memory:");
      const e = event("Line follower");
      c.decideEvent(db, who(JS), { id: e.id, ...yes });
      expect(event("Line follower")).toMatchObject({ status: "approved", decided_by: id(JS) });
      expect(told(DEV)).toMatch(/was approved/);
      expect(told("Arjun Verma")).toContain(`Robotics: ${e.title} on ${date}.`);
      expect(told(RIYA)).toBe("");
      expect(() => c.decideEvent(db, who(TECH), { id: e.id, ...no })).toThrow(/already decided/);
    } finally {
      vi.useRealTimers();
      db.close();
    }
  });
  it("sends back with a note and does not tell followers", () => {
    expect(() => c.decideEvent(db, who(JS), { id: event("Line follower").id, decision: "no" })).toThrow(/reason/);
    c.decideEvent(db, who(JS), { id: event("Line follower").id, ...no });
    expect(told(DEV)).toMatch(/sent back\. Note: Not clear/);
    expect(told("Arjun Verma")).not.toMatch(/Line follower/);
  });
  it("another wing's General Secretary is told who looks after an event, and cannot decide it", () => {
    const e = event("Line follower");
    for (const name of [GS, "Vikram Chauhan", "Sana Ali"]) expect(() => c.decideEvent(db, who(name), { id: e.id, ...yes }), name).toThrow("The Technical, Literary and Management wing looks after this. General Secretary: Tara Srivastava.");
    expect(event("Line follower").status).toBe("pending");
    const rows = c.pendingEvents(db, who(GS)).map(x => ({ wing: x.wing, by: x.created_by, name: x.title }));
    expect(c.elsewhere(db, who(GS), rows)).toEqual([expect.stringMatching(/Line follower.*Tara Srivastava/)]);
    expect(councilCounts(db, who(GS)).events).toBe(0);
    expect(councilCounts(db, who(TECH)).events).toBe(1);
  });
  it("a Joint Secretary's own event waits, and only another person of the wing lets it through", () => {
    const at = addDays(todayIST(), 5), made = createEvent(db, who(JS), { club: "", title: "Quiz evening", about: "A quiz for everyone.", venue: "Main hall", day: at, from: "17:00", to: "18:00" });
    const status = () => one<Event>(db, "select * from events where id = ?", made)!.status;
    expect(status()).toBe("pending");
    expect(() => c.decideEvent(db, who(JS), { id: made, ...yes })).toThrow(/You created/);
    c.decideEvent(db, who(TECH), { id: made, ...yes });
    expect(status()).toBe("approved");
  });
  it("nobody approves their own event", () => {
    run(db, "update events set created_by = ? where id = ?", id(JS), event("Line follower").id);
    expect(() => c.decideEvent(db, who(JS), { id: event("Line follower").id, ...yes })).toThrow(/You created/);
  });
  it("finds a clash at the same venue, and ignores placeholders and events that only touch", () => {
    const add = (title: string, from: string, to: string, venue: string, status = "approved") =>
      run(db, "insert into events (title, starts_at, ends_at, venue, status, created_by) values (?, ?, ?, ?, ?, 4)", title, from, to, venue, status);
    const titles = (e: Event) => clashes(db, who(TECH), e, e.id).filter(x => x.hall).map(x => x.title);
    add("Main", "2027-02-01T10:00", "2027-02-01T12:00", "Main Hall", "pending");
    add("Overlaps", "2027-02-01T11:00", "2027-02-01T13:00", " main hall ");
    add("Also waiting", "2027-02-01T09:00", "2027-02-01T18:00", "MAIN HALL", "pending");
    add("Touches", "2027-02-01T12:00", "2027-02-01T13:00", "Main Hall");
    add("Rejected", "2027-02-01T10:00", "2027-02-01T12:00", "Main Hall", "rejected");
    add("Elsewhere", "2027-02-01T10:00", "2027-02-01T12:00", "Lawn");
    expect(titles(event("Main"))).toEqual(["Also waiting", "Overlaps"]);
    add("Unknown one", "2027-02-02T10:00", "2027-02-02T12:00", "[Venue to confirm]");
    add("Unknown two", "2027-02-02T10:00", "2027-02-02T12:00", "[Venue to confirm]");
    expect(titles(event("Unknown one"))).toEqual([]);
  });
});

it("counts requests to correct a branch and for women-only plans, but not one's own or an alumni's joining note", () => {
  const counts = (name: string) => { const { details, women } = councilCounts(db, who(name)); return [details, women]; };
  const before = counts(TECH);
  for (const [name, status] of [[RIYA, "open"], [JS, "open"], [DEV, "joining"], [DEV, "approved"]]) run(db, "insert into detail_changes (user_id, branch, year, reason, status) values (?, 'EE', 2, 'Testing', ?)", id(name), status);
  for (const name of [RIYA, JS]) run(db, "update users set women = 'asked' where id = ?", id(name));
  expect(counts(TECH)).toEqual([before[0] + 2, before[1] + 2]);
  expect(counts(JS)).toEqual([before[0] + 1, before[1] + 1]);
});

describe("papers", () => {
  it("approves once and tells the uploader", () => {
    c.decidePaper(db, who(JS), { id: paper(), ...yes });
    expect(told(RIYA)).toMatch(/Thermodynamics, End semester 2025 was approved/);
    expect(() => c.decidePaper(db, who(GS), { id: paper(), ...no })).toThrow(/already decided/);
  });
  it("nobody approves their own paper", () => {
    run(db, "update papers set uploaded_by = ? where id = ?", id(JS), paper());
    expect(() => c.decidePaper(db, who(JS), { id: paper(), ...yes })).toThrow(/You added/);
  });
});

describe("reports", () => {
  it("groups reports of one message and shows nothing else from the chat", () => {
    for (const [name, reason] of [[RIYA, "Abuse or hate"], [DEV, "Abuse or hate"], [JS, "Spam or scam"]])
      run(db, "insert into reports (message_id, reporter_id, reason) values (1, ?, ?)", id(name), reason);
    const [r, ...rest] = c.openReports(db, who(JS));
    expect(rest).toEqual([]);
    expect(r).toMatchObject({ id: 1, n: 3, author: "Arjun Verma" });
    expect(JSON.parse(r.reasons)).toEqual(["Abuse or hate", "Spam or scam"]);
  });
});
