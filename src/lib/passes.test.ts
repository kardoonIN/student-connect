import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB, type Event } from "./db";
import { getEvent, markHere, toggleGoing } from "./events";
import { festBySlug } from "./fests";
import { addDays, nowIST, todayIST } from "./format";
import * as p from "./passes";
import { loadViewer } from "./permissions";

let db: DB, event: number;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const club = (slug: string) => one<{ id: number }>(db, "select id from clubs where slug = ?", slug)!.id;
const RIYA = "Riya Sharma", ARJUN = "Arjun Verma", KAVYA = "Kavya Nair", DEV = "Dev Mishra"; // Dev coordinates Robotics
const utsav = () => festBySlug(db, "utsav")!;
const at = (minutes: number) => nowIST(new Date(Date.now() + minutes * 60_000));
const newEvent = (from = -30, over: { club?: string; fest?: number } = {}) => Number(run(db, "insert into events (club_id, wing, title, about, venue, starts_at, ends_at, status, created_by, fest_id) values (?, 'technical', 'Drone demo', 'x', 'Ground', ?, ?, 'approved', ?, ?)", club(over.club ?? "robotics"), at(from), at(from + 120), id(DEV), over.fest ?? null).lastInsertRowid);
const code = (name: string, e = event) => { toggleGoing(db, who(name), e, true); return p.eventPass(db, who(name), e)!.code; };
const join = (name: string, slug: string) => run(db, "insert into roles (user_id, role, club_id, starts_at) values (?, 'member', ?, datetime('now', '-1 day'))", id(name), club(slug));
const volunteer = (name: string, area: string, status = "in") => run(db, "insert or replace into fest_helpers (fest_id, user_id, area, status) values (?, ?, ?, ?)", utsav().id, id(name), area, status);
beforeEach(() => {
  db = openDb(":memory:"); run(db, "delete from fest_helpers");
  run(db, "delete from roles where user_id = ? or (user_id in (?, ?) and club_id = ?)", id(ARJUN), id(RIYA), id(KAVYA), club("robotics"));
  event = newEvent();
});

describe("an event pass", () => {
  it("works once, records who checked it, and says so the second time", () => {
    const c = code(RIYA);
    expect(p.lookUp(db, who(DEV), `https://college.example/pass/${c}`)).toMatchObject({ name: RIYA, state: "ready", title: "Drone demo" });
    expect(p.eventPass(db, who(RIYA), event)!.used).toBeNull(); // looking does not use it
    expect(p.letIn(db, who(DEV), c)).toBe(`${RIYA} is in.`);
    expect(() => p.letIn(db, who(DEV), c)).toThrow(/Already used today at .*Dev Mishra/);
    expect(one(db, "select checked_by from rsvps where code = ?", c)).toEqual({ checked_by: id(DEV) });
  });
  it("can be checked only by the team of its event, and a stranger learns nothing", () => {
    const c = code(RIYA), wrong = "0123456789";
    const said = (name: string, x: string) => { try { p.lookUp(db, who(name), x); return "opened"; } catch (e) { return (e as Error).message; } };
    // The holder, a classmate, another club's coordinator, a General Secretary of another wing and someone not confirmed.
    for (const name of [RIYA, ARJUN, "Neha Gupta", "Aditi Rao", "Pooja Yadav"]) {
      expect(said(name, c), name).toMatch(/Only the team/);
      expect(said(name, c), name).toBe(said(name, wrong)); // a real code and a made-up one look the same
      expect(() => p.letIn(db, who(name), c), name).toThrow(/Only the team/);
      expect(() => p.reopenPass(db, who(name), c), name).toThrow(/Only the team/);
    }
    expect(p.eventPass(db, who(RIYA), event)!.used).toBeNull();
  });
  it("is refused at another door, before the time, after it, when cancelled and for a blocked account", () => {
    const c = code(RIYA), other = newEvent();
    expect(() => p.letIn(db, who(DEV), c, `event:${other}`)).toThrow(/for Drone demo, not for this door/);
    const early = code(RIYA, newEvent(60 * 5)); // checking opens two hours before
    expect(p.lookUp(db, who(DEV), early)).toMatchObject({ state: "closed", note: expect.stringMatching(/^Checking starts on/) });
    expect(() => p.letIn(db, who(DEV), early)).toThrow(/Checking starts/);
    run(db, "update events set starts_at = ?, ends_at = ? where id = ?", at(-60 * 50), at(-60 * 48), event);
    expect(() => p.letIn(db, who(DEV), c)).toThrow(/is over/);
    const gone = code(RIYA, other); run(db, "update events set status = 'cancelled' where id = ?", other);
    expect(() => p.letIn(db, who(DEV), gone)).toThrow(/not running/);
    const blocked = code(ARJUN, newEvent()); run(db, "update users set suspended = 1 where id = ?", id(ARJUN));
    expect(() => p.letIn(db, who(DEV), blocked)).toThrow(/not active/);
  });
  it("can't be thrown away after use to get a new one, and only an organiser makes it work again", () => {
    const c = code(RIYA); join(KAVYA, "robotics"); p.setHelper(db, who(DEV), { id: event, person: id(KAVYA), on: "1" });
    p.letIn(db, who(KAVYA), c);
    expect(() => toggleGoing(db, who(RIYA), event, false)).toThrow(/already checked in/);
    expect(p.lookUp(db, who(KAVYA), c).canReopen).toBe(false);
    expect(() => p.reopenPass(db, who(KAVYA), c)).toThrow(/Only the organisers/);
    p.reopenPass(db, who(DEV), c);
    expect(p.letIn(db, who(DEV), c)).toMatch(/is in/);
    expect(all(db, "select 1 from audit_log where action = 'Made pass work again'")).toHaveLength(1);
  });
  it("and the door list are one list", () => {
    const c = code(RIYA); markHere(db, who(DEV), event, id(RIYA), true);
    expect(() => p.letIn(db, who(DEV), c)).toThrow(/Already used/);
    markHere(db, who(DEV), event, id(RIYA), false);
    expect(p.letIn(db, who(DEV), c)).toMatch(/is in/);
  });
  it("reads a scanned link and a code typed with spaces, and nothing else", () => {
    for (const x of ["https://a.b/pass/00ff00ff00", "00FF 00FF 00", "00ff-00ff-00 "]) expect(p.readCode(x), x).toBe("00FF00FF00");
    for (const x of ["", "https://a.b/events/4", "00FF00FF0", "00FF00FF00' or 1=1", "upi://pay?pa=x"]) expect(p.readCode(x), x).toBeNull();
  });
});

describe("helpers at the door", () => {
  const e = () => getEvent(db, event, null)! as Event;
  it("come only from the club and the fest, are chosen only by organisers, and lose it when they leave", () => {
    expect(() => p.setHelper(db, who(DEV), { id: event, person: id(ARJUN), on: "1" })).toThrow(/club's members/);
    join(ARJUN, "robotics");
    expect(() => p.setHelper(db, who(ARJUN), { id: event, person: id(ARJUN), on: "1" })).toThrow(/Only the organisers/);
    expect(p.checksEvent(db, who(ARJUN), e())).toBe(false); // being a member is not enough
    p.setHelper(db, who(DEV), { id: event, person: id(ARJUN), on: "1" });
    expect(p.checksEvent(db, who(ARJUN), e())).toBe(true);
    expect(p.checksEvent(db, who(ARJUN), getEvent(db, newEvent(), null)!)).toBe(false); // only this event
    expect(p.letIn(db, who(ARJUN), code(RIYA))).toMatch(/is in/);
    run(db, "update roles set ends_at = datetime('now', '-1 minute') where user_id = ? and club_id = ?", id(ARJUN), club("robotics"));
    expect(p.checksEvent(db, who(ARJUN), e())).toBe(false);
    expect(p.doorHelpers(db, e())).toEqual([]);
  });
  it("can be taken off again", () => {
    join(ARJUN, "robotics"); p.setHelper(db, who(DEV), { id: event, person: id(ARJUN), on: "1" });
    p.setHelper(db, who(DEV), { id: event, person: id(ARJUN), on: "0" });
    expect(p.checksEvent(db, who(ARJUN), e())).toBe(false);
  });
});

describe("a fest pass", () => {
  const GS = "Aditi Rao", open = (from = 0, to = 1) => { run(db, "update fests set starts_on = ?, ends_on = ? where id = ?", addDays(todayIST(), from), addDays(todayIST(), to), utsav().id); p.openFestPasses(db, who(GS), { id: utsav().id, on: "1" }); };
  const take = (name: string) => { p.takeFestPass(db, who(name), { id: utsav().id }); return p.festPass(db, who(name), utsav().id)!.code; };
  it("is opened only by the fest's own council team, and only when it has dates", () => {
    expect(() => p.openFestPasses(db, who(GS), { id: utsav().id, on: "1" })).toThrow(/dates/);
    for (const name of [RIYA, DEV, "Mohit Saxena"]) expect(() => p.openFestPasses(db, who(name), { id: utsav().id, on: "1" }), name).toThrow(/council team/);
    expect(() => take(RIYA)).toThrow(/not open/);
    open();
    expect(() => take("Pooja Yadav")).toThrow(/confirm/);
    expect(take(RIYA)).toBe(take(RIYA)); // asking twice keeps the same pass
  });
  it("is checked once, only by the team and the registration volunteers", () => {
    open(); const c = take(RIYA);
    volunteer(ARJUN, "stage"); volunteer(KAVYA, "registration", "asked");
    for (const name of [RIYA, ARJUN, KAVYA, DEV, "Mohit Saxena"]) {
      expect(() => p.letIn(db, who(name), c), name).toThrow(/Only the team/);
      expect(() => p.festPassCount(db, who(name), utsav()), name).toThrow(/Only the team/);
    }
    volunteer(KAVYA, "registration");
    expect(p.letIn(db, who(KAVYA), c, `fest:${utsav().id}`)).toMatch(/is in/);
    expect(() => p.letIn(db, who(GS), c)).toThrow(/Already used/);
    expect(p.festPassCount(db, who(KAVYA), utsav())).toEqual({ taken: 1, used: 1 });
  });
  it("does not work before the first day", () => {
    open(3, 4); const c = take(RIYA);
    expect(() => p.letIn(db, who(GS), c)).toThrow(/The fest starts on/);
  });
  it("lets the fest team check the fest's events, whoever holds them", () => {
    open(); const e = newEvent(-10, { fest: utsav().id }), c = code(RIYA, e);
    volunteer(KAVYA, "registration");
    expect(p.lookUp(db, who(KAVYA), c).state).toBe("ready");
    expect(p.letIn(db, who(GS), c)).toMatch(/is in/);
    expect(() => p.lookUp(db, who(KAVYA), code(RIYA))).toThrow(/Only the team/); // not an event outside the fest
  });
});
