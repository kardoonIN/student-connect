import { beforeEach, describe, expect, it } from "vitest";
import * as a from "./auditions";
import { complete, TEMPLATES, type Question } from "./audition-kit";
import { all, one, openDb, run, type Application, type Audition, type DB } from "./db";
import { addDays, todayIST } from "./format";
import { isMember, loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const clubId = (slug: string) => one<{ id: number }>(db, "select id from clubs where slug = ?", slug)!.id;
const audition = (slug: string) => one<Audition>(db, "select * from auditions where club_id = ? order by id", clubId(slug))!;
const alerts = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? order by id desc", id(name)).map(n => n.text);
const form = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const row = (name: string, slug = "sargam") => one<Application>(db, "select * from applications where user_id = ? and audition_id = ?", id(name), audition(slug).id)!;
const apply = (name: string, extra: Record<string, string | string[]> = {}) => a.applyToAudition(db, who(name), form({ audition: String(audition("sargam").id), role: "Guitar", q0: "None yet, I want to learn", q1: "Guitar, old Hindi songs", q2: "", q3: ["Monday", "Weekend"], ...extra }));
const setup = (o = {}) => ({ club: clubId("sargam"), draft: false, title: "Winter auditions", roles: ["Vocals", "Drums"], form: [], rounds: [], criteria: ["Rhythm"], closes_on: addDays(todayIST(), 7), ...o });
const question = (o: Partial<Question>): Question => ({ ...complete({ label: "A question" }, "q1"), ...o });
const slots = (by: string, slug: string, o = {}) => a.addSlots(db, who(by), { audition: audition(slug).id, round: 1, day: addDays(todayIST(), 3), from: "17:00", until: "17:30", minutes: 10, places: 1, venue: "Seminar Hall", ...o });
const slotIds = (slug: string) => all<{ id: number }>(db, "select id from audition_slots where audition_id = ? order by starts_at, id", audition(slug).id).map(s => s.id);
const OUTSIDERS = ["Aditi Rao", "Mohit Saxena", "Platform Admin", "Neha Gupta", "Riya Sharma", "Arjun Verma"];

beforeEach(() => { db = openDb(":memory:"); });

describe("applying", () => {
  it("saves answers by question and tells the audition team", () => {
    expect(apply("Arjun Verma")).toBe("Application sent.");
    expect(row("Arjun Verma")).toMatchObject({ stage: "applied", role: "Guitar" });
    expect(a.answersOf(row("Arjun Verma"))).toMatchObject({ q1: "Guitar, old Hindi songs", q2: "", q3: ["Monday", "Weekend"] });
    expect(alerts("Neha Gupta")[0]).toBe("Arjun Verma applied to Sargam for Guitar.");
  });
  it("refuses unconfirmed people, alumni, members, and the wrong year", () => {
    expect(() => apply("Pooja Yadav")).toThrow(/confirm/);
    expect(() => apply("Karan Singh")).toThrow(/current students/);
    expect(() => apply("Riya Sharma")).toThrow(/already in/);
    run(db, "update auditions set years = '[2,3]'");
    expect(() => apply("Arjun Verma")).toThrow(/only for year 2 and 3/);
  });
  it("refuses a closed audition, a draft, and a club that is not live", () => {
    run(db, "update auditions set closes_on = ?", addDays(todayIST(), -1));
    expect(() => apply("Arjun Verma")).toThrow(/closed/);
    run(db, "update auditions set closes_on = ?, draft = 1", todayIST());
    expect(() => apply("Arjun Verma")).toThrow(/does not exist/);
    run(db, "update auditions set draft = 0"); run(db, "update clubs set status = 'pending'");
    expect(() => apply("Arjun Verma")).toThrow(/does not exist/);
  });
  it("checks every answer against its question", () => {
    for (const [o, why] of [[{ role: "Manager" }, /Choose/], [{ q1: "  " }, /Please answer/], [{ q0: "Something else" }, /Choose one/], [{ q2: "javascript:alert(1)" }, /https/], [{ q3: ["Someday"] }, /Please answer/], [{ q1: "x".repeat(2001) }, /2,000/]] as const)
      expect(() => apply("Arjun Verma", o as Record<string, string>)).toThrow(why);
    expect(row("Arjun Verma")).toBeUndefined();
  });
  it("asks a question for one role only of people who chose that role", () => {
    run(db, "update auditions set form = ?", JSON.stringify([question({ roles: ["Vocals"], label: "Your range" })]));
    apply("Arjun Verma", { q1: "" });
    expect(a.answersOf(row("Arjun Verma"))).toEqual({});
    a.withdrawApplication(db, who("Arjun Verma"), row("Arjun Verma").id);
    expect(() => apply("Arjun Verma", { q1: "", role2: "Vocals" })).toThrow(/Your range/);
  });
  it("can be changed until the team moves it, and not after", () => {
    apply("Arjun Verma");
    expect(apply("Arjun Verma", { role: "Vocals" })).toBe("Changes saved.");
    expect(row("Arjun Verma").role).toBe("Vocals");
    a.invite(db, who("Neha Gupta"), [row("Arjun Verma").id], 1);
    expect(() => apply("Arjun Verma")).toThrow(/already applied/);
  });
  it("only the applicant withdraws, marks go away, and they can apply again", () => {
    apply("Arjun Verma");
    const mine = row("Arjun Verma");
    for (const name of ["Riya Sharma", "Neha Gupta"]) expect(() => a.withdrawApplication(db, who(name), mine.id)).toThrow(/your own/);
    a.giveMarks(db, who("Neha Gupta"), form({ id: String(mine.id), s0: "4", s1: "4", s2: "4", s3: "4" }));
    a.withdrawApplication(db, who("Arjun Verma"), mine.id);
    expect(all(db, "select 1 from application_marks where application_id = ?", mine.id)).toEqual([]);
    expect(() => a.withdrawApplication(db, who("Arjun Verma"), mine.id)).toThrow(/finished/);
    apply("Arjun Verma");
    expect(row("Arjun Verma")).toMatchObject({ id: mine.id, stage: "applied" });
  });
});

describe("who sees what", () => {
  it("only this club's audition team opens the desk, with no email or phone in it", () => {
    const robo = audition("robotics").id;
    for (const name of ["Dev Mishra", "Kavya Nair"]) {
      const [p] = a.applicants(db, who(name), robo);
      expect(p.name).toBe("Arjun Verma");
      for (const key of ["email", "phone"]) expect(p).not.toHaveProperty(key);
    }
    for (const name of OUTSIDERS) {
      expect(() => a.applicants(db, who(name), robo)).toThrow(/audition team/);
      expect(() => a.deskSlots(db, who(name), robo)).toThrow(/audition team/);
      expect(() => a.clubAuditions(db, who(name), clubId("robotics"))).toThrow(/audition team/);
    }
  });
  it("a core member without the auditions power is refused", () => {
    run(db, "update roles set can = '[\"posts\"]' where user_id = ?", id("Kavya Nair"));
    expect(() => a.applicants(db, who("Kavya Nair"), audition("robotics").id)).toThrow(/audition team/);
  });
  it("others' marks stay hidden until you have given yours, and stepping aside does not count", () => {
    const p = row("Arjun Verma", "robotics").id, robo = audition("robotics").id, see = (name: string) => a.applicants(db, who(name), robo)[0];
    a.giveMarks(db, who("Dev Mishra"), form({ id: String(p), s0: "5", s1: "4", s2: "5", s3: "4", note: "Great hands" }));
    expect(see("Kavya Nair")).toMatchObject({ marks: [], score: null, markers: 1 });
    a.giveMarks(db, who("Kavya Nair"), form({ id: String(p), aside: "1" }));
    expect(see("Kavya Nair").marks).toHaveLength(2);
    expect(see("Dev Mishra")).toMatchObject({ score: 4.5, markers: 1 });
    expect(() => a.giveMarks(db, who("Dev Mishra"), form({ id: String(p), s0: "9" }))).toThrow(/mark for each/);
  });
  it("the applicant never gets a waiting result, attendance or marks", () => {
    const p = row("Arjun Verma", "robotics");
    a.decide(db, who("Dev Mishra"), [p.id], { decision: "not_selected", note: "Try again" });
    const mine = a.myApplication(db, id("Arjun Verma"), p.audition_id)!;
    for (const key of ["decision", "decision_note", "came"]) expect(mine).not.toHaveProperty(key);
    expect(mine.stage).toBe("shortlisted");
  });
  it("a photo opens only for its sender and that club's audition team", () => {
    const file = "a".repeat(32) + ".webp";
    run(db, "update auditions set form = ? where id = ?", JSON.stringify([question({ type: "photo" })]), audition("robotics").id);
    run(db, "update applications set answers = ? where id = ?", JSON.stringify({ q1: file }), row("Arjun Verma", "robotics").id);
    expect(["Arjun Verma", "Dev Mishra", "Neha Gupta", "Aditi Rao", "Platform Admin"].map(n => a.canSeeAuditionPhoto(db, who(n), file))).toEqual([true, true, false, false, false]);
    expect(a.canSeeAuditionPhoto(db, null, file)).toBe(false);
    // A file name typed into a text answer opens nothing.
    run(db, "update auditions set form = ? where id = ?", JSON.stringify([question({ type: "short" })]), audition("robotics").id);
    expect(a.canSeeAuditionPhoto(db, who("Arjun Verma"), file)).toBe(false);
  });
});

describe("times", () => {
  beforeEach(() => { run(db, "delete from audition_slots"); });
  const arjun = () => row("Arjun Verma", "robotics");
  it("only the team makes times, for a real round and a future day", () => {
    for (const name of OUTSIDERS) expect(() => slots(name, "robotics")).toThrow(/audition team/);
    expect(() => slots("Dev Mishra", "robotics", { round: 9 })).toThrow(/round/);
    expect(() => slots("Dev Mishra", "robotics", { day: addDays(todayIST(), -1) })).toThrow(/still to come/);
    expect(() => slots("Dev Mishra", "robotics", { until: "16:00" })).toThrow(/after the start/);
    expect(slots("Dev Mishra", "robotics")).toMatch(/^3 times added/);
    expect(alerts("Arjun Verma")[0]).toBe("Choose your Robotics audition time.");
  });
  it("an invited person books one, others are refused, and a full time is refused", () => {
    slots("Dev Mishra", "robotics");
    const [first, second] = slotIds("robotics");
    expect(() => a.bookSlot(db, who("Riya Sharma"), arjun().id, first)).toThrow(/your own/);
    a.bookSlot(db, who("Arjun Verma"), arjun().id, first);
    expect(arjun()).toMatchObject({ stage: "audition", slot_id: first });
    run(db, "insert into applications (audition_id, user_id, role, stage) values (?, ?, 'Programming', 'shortlisted')", audition("robotics").id, id("Riya Sharma"));
    const riya = row("Riya Sharma", "robotics").id;
    expect(a.slotsForMe(db, who("Riya Sharma"), audition("robotics").id).map(s => s.left)).toEqual([0, 1, 1]);
    expect(a.slotsForMe(db, who("Riya Sharma"), audition("robotics").id)[0]).not.toHaveProperty("people");
    expect(() => a.bookSlot(db, who("Riya Sharma"), riya, first)).toThrow(/last place/);
    a.bookSlot(db, who("Arjun Verma"), arjun().id, second);
    a.bookSlot(db, who("Riya Sharma"), riya, first);
  });
  it("needs an invitation, and stops two auditions at the same time", () => {
    slots("Dev Mishra", "robotics"); a.bookSlot(db, who("Arjun Verma"), arjun().id, slotIds("robotics")[0]);
    apply("Arjun Verma"); slots("Neha Gupta", "sargam");
    const mine = row("Arjun Verma").id, [first, second] = slotIds("sargam");
    expect(() => a.bookSlot(db, who("Arjun Verma"), mine, first)).toThrow(/after the club invites/);
    a.invite(db, who("Neha Gupta"), [mine], 1);
    expect(() => a.bookSlot(db, who("Arjun Verma"), mine, slotIds("robotics")[1])).toThrow(/does not exist/);
    expect(() => a.bookSlot(db, who("Arjun Verma"), mine, first)).toThrow(/your Robotics audition/);
    // The team learns that the time does not suit, not which club it is.
    expect(() => a.giveSlot(db, who("Neha Gupta"), mine, first)).toThrow(/^Arjun Verma has something else/);
    a.bookSlot(db, who("Arjun Verma"), mine, second);
  });
  it("a removed time sends the person back to choose, and tells them", () => {
    slots("Dev Mishra", "robotics"); a.bookSlot(db, who("Arjun Verma"), arjun().id, slotIds("robotics")[0]);
    for (const name of OUTSIDERS) expect(() => a.removeSlot(db, who(name), slotIds("robotics")[0])).toThrow(/audition team/);
    a.removeSlot(db, who("Dev Mishra"), slotIds("robotics")[0]);
    expect(arjun()).toMatchObject({ stage: "shortlisted", slot_id: null });
    expect(alerts("Arjun Verma")[0]).toMatch(/cancelled your time/);
  });
});

describe("deciding", () => {
  const p = () => row("Arjun Verma", "robotics");
  it("only the team invites, marks, notes who came, decides and sends", () => {
    for (const name of OUTSIDERS) {
      expect(() => a.invite(db, who(name), [p().id], 2)).toThrow(/permission/);
      expect(() => a.decide(db, who(name), [p().id], { decision: "selected" })).toThrow(/permission/);
      expect(() => a.giveMarks(db, who(name), form({ id: String(p().id), aside: "1" }))).toThrow(/permission/);
      expect(() => a.setCame(db, who(name), p().id, true)).toThrow(/permission/);
      expect(() => a.sendResults(db, who(name), audition("robotics").id)).toThrow(/audition team/);
    }
    expect(p()).toMatchObject({ stage: "shortlisted", decision: "" });
  });
  it("results stay quiet until sent, then give exactly one member role", () => {
    const before = alerts("Arjun Verma").length;
    run(db, "update applications set updated_at = '2020-01-01' where id = ?", p().id);
    a.decide(db, who("Dev Mishra"), [p().id], { decision: "selected", note: "Welcome" });
    expect(p().updated_at).toBe("2020-01-01"); // The applicant can see this date, so it must not hint at a result.
    expect(alerts("Arjun Verma")).toHaveLength(before);
    expect(isMember(who("Arjun Verma"), clubId("robotics"))).toBe(false);
    expect(a.sendResults(db, who("Dev Mishra"), audition("robotics").id)).toBe("1 result sent.");
    expect(alerts("Arjun Verma")[0]).toBe("Robotics selected you. You are now a member.");
    expect(isMember(who("Arjun Verma"), clubId("robotics"))).toBe(true);
    expect(p()).toMatchObject({ stage: "selected", note_to_applicant: "Welcome", decision: "" });
    expect(() => a.sendResults(db, who("Dev Mishra"), audition("robotics").id)).toThrow(/No new results/);
    expect(() => a.decide(db, who("Dev Mishra"), [p().id], { decision: "not_selected" })).toThrow(/already has a result/);
  });
  it("someone on the waiting list can still be selected later", () => {
    const send = (decision: string) => { a.decide(db, who("Dev Mishra"), [p().id], { decision }); a.sendResults(db, who("Dev Mishra"), audition("robotics").id); };
    send("waitlisted"); expect(p().stage).toBe("waitlisted");
    send("selected"); expect(p().stage).toBe("selected");
  });
  it("moves to the next round without a time, and not backwards", () => {
    slots("Dev Mishra", "robotics"); a.bookSlot(db, who("Arjun Verma"), p().id, slotIds("robotics")[0]);
    expect(() => a.invite(db, who("Dev Mishra"), [p().id], 1)).toThrow(/already in this round/);
    a.invite(db, who("Dev Mishra"), [p().id], 2, "Bring your laptop");
    expect(p()).toMatchObject({ stage: "shortlisted", round: 2, slot_id: null, note_to_applicant: "Bring your laptop" });
    expect(() => a.invite(db, who("Dev Mishra"), [p().id], 7)).toThrow(/round of this audition/);
  });
  it("nobody decides on, marks, or reads marks about themselves", () => {
    a.decide(db, who("Dev Mishra"), [p().id], { decision: "selected" });
    run(db, "insert into roles (user_id, role, club_id) values (?, 'coordinator', ?)", id("Arjun Verma"), clubId("robotics"));
    expect(() => a.decide(db, who("Arjun Verma"), [p().id], { decision: "selected" })).toThrow(/your own/);
    expect(() => a.giveMarks(db, who("Arjun Verma"), form({ id: String(p().id), aside: "1" }))).toThrow(/your own/);
    expect(a.applicants(db, who("Arjun Verma"), audition("robotics").id)[0]).toMatchObject({ decision: "", marks: [], markers: 0 });
    expect(() => a.sendResults(db, who("Arjun Verma"), audition("robotics").id)).toThrow(/No new results/);
  });
});

describe("setting up", () => {
  const last = () => one<Audition>(db, "select * from auditions order by id desc")!;
  it("only the club's audition team opens, changes, closes or deletes one", () => {
    const old = audition("sargam").id;
    for (const name of ["Dev Mishra", "Riya Sharma", "Aditi Rao", "Platform Admin"]) {
      expect(() => a.saveAudition(db, who(name), setup())).toThrow(/permission/);
      expect(() => a.saveAudition(db, who(name), setup({ id: old }))).toThrow(/audition team/);
      expect(() => a.setAuditionOpen(db, who(name), old, false)).toThrow(/audition team/);
    }
    // The club sent by the form is ignored for an audition that exists.
    expect(() => a.saveAudition(db, who("Dev Mishra"), setup({ id: old, club: clubId("robotics") }))).toThrow(/audition team/);
  });
  it("a draft is only for the team and tells nobody until it opens", () => {
    const before = alerts("Riya Sharma").length;
    const { id: made } = a.saveAudition(db, who("Neha Gupta"), setup({ draft: true, roles: [] }));
    expect(a.auditionById(db, made)).toBeUndefined();
    expect(a.auditionsFor(db, clubId("sargam"), null).some(x => x.id === made)).toBe(false);
    expect(alerts("Riya Sharma")).toHaveLength(before);
    expect(() => a.saveAudition(db, who("Neha Gupta"), setup({ id: made, roles: [] }))).toThrow(/at least one role/);
    a.saveAudition(db, who("Neha Gupta"), setup({ id: made }));
    expect(alerts("Riya Sharma")[0]).toMatch(/^Sargam auditions are open till/);
    expect(() => a.saveAudition(db, who("Neha Gupta"), setup({ id: made, draft: true }))).toThrow(/already open/);
  });
  it("roles and questions are fixed once someone has applied", () => {
    apply("Arjun Verma");
    const old = audition("sargam");
    a.saveAudition(db, who("Neha Gupta"), setup({ id: old.id, title: "New title", roles: ["Drums"], form: [], rounds: JSON.parse(old.rounds) }));
    expect(audition("sargam")).toMatchObject({ title: "New title", roles: old.roles, form: old.form });
    expect(() => a.saveAudition(db, who("Neha Gupta"), setup({ id: old.id, rounds: [] }))).toThrow(/round can't be removed/);
  });
  it("refuses a past date, one answer to choose from, and doubled ids", () => {
    const save = (o: object) => () => a.saveAudition(db, who("Neha Gupta"), setup(o));
    expect(save({ closes_on: addDays(todayIST(), -1) })).toThrow(/past/);
    expect(save({ results_on: todayIST() })).toThrow(/result date/);
    expect(save({ form: [question({ type: "one", options: ["Only one"] })] })).toThrow(/two answers/);
    expect(save({ form: [question({}), question({})] })).toThrow(/share one id/);
  });
  it("closes, reopens, and refuses to reopen after the last date", () => {
    const old = audition("sargam").id, neha = () => who("Neha Gupta");
    a.setAuditionOpen(db, neha(), old, false); expect(() => apply("Arjun Verma")).toThrow(/closed/);
    a.setAuditionOpen(db, neha(), old, true); apply("Arjun Verma");
    run(db, "update auditions set closes_on = ?", addDays(todayIST(), -1));
    expect(() => a.setAuditionOpen(db, neha(), old, true)).toThrow(/last date has passed/);
  });
  it("every ready template can be opened as it is", () => {
    for (const t of TEMPLATES) {
      a.saveAudition(db, who("Neha Gupta"), setup({ ...t, id: undefined, form: t.form.map((q, i) => complete(q, `q${i}`)) }));
      expect(a.formOf(last()).length).toBe(t.form.length);
    }
  });
});
