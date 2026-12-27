import { beforeEach, describe, expect, it } from "vitest";
import { channelFor, sendMessage } from "./chat";
import { all, one, openDb, run, type DB, type User } from "./db";
import { todos } from "./home";
import { alerts as alertsOf, markAlertsRead } from "./alerts";
import * as people from "./people";
import { canUseChannel, loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const form = (o: Record<string, string | number>) => { const f = new FormData(); for (const k in o) f.set(k, String(o[k])); return f; };
const names = (viewer: string, q: string) => people.findPeople(db, who(viewer), { q }).map(p => p.name);
const ask = (from: string, to: string) => people.requestTalk(db, who(from), form({ id: id(to) }));
const answer = (name: string, a: "accept" | "decline") => people.answerTalk(db, who(name), form({ slug: people.talkRequests(db, who(name))[0].slug, answer: a }));
const talks = () => all(db, "select 1 from talks").length;
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from talks"); });
const share = (name: string, privacy: Record<string, string>, more: Record<string, string> = {}) => {
  run(db, "update users set privacy = ? where name = ?", JSON.stringify(privacy), name);
  for (const [k, v] of Object.entries(more)) run(db, `update users set ${k} = ? where name = ?`, v, name);
};
const connect = (a: string, b: string) => { ask(a, b); answer(b, "accept"); };

describe("search", () => {
  it("shows only listed, confirmed people who are not suspended", () => {
    expect(names("Riya Sharma", "arjun")).toEqual(["Arjun Verma"]);
    expect(names("Riya Sharma", "pooja")).toEqual([]);
    run(db, "update users set listed = 0 where name = 'Arjun Verma'");
    run(db, "update users set suspended = 1 where name = 'Dev Mishra'");
    expect(names("Riya Sharma", "arjun")).toEqual([]);
    expect(names("Aditi Rao", "arjun")).toEqual([]);
    expect(names("Riya Sharma", "dev")).toEqual([]);
  });
  it("never returns an email", () => {
    const all = people.findPeople(db, who("Riya Sharma"));
    expect(all.length).toBeGreaterThan(1);
    expect(JSON.stringify([all, people.findPerson(db, who("Riya Sharma"), id("Arjun Verma"))])).not.toMatch(/@|email|password/);
  });
  it("needs a confirmed account", () => {
    expect(names("Pooja Yadav", "arjun")).toEqual([]);
    expect(people.findPeople(db, null, { q: "arjun" })).toEqual([]);
    expect(people.findPerson(db, who("Pooja Yadav"), id("Arjun Verma"))).toBeNull();
  });
  it("treats % and _ as plain letters", () => {
    expect(names("Riya Sharma", "%%")).toEqual([]);
    expect(names("Riya Sharma", "__")).toEqual([]);
  });
});

describe("directory and suggestions", () => {
  const list = (f: people.PeopleFilter) => people.findPeople(db, who("Riya Sharma"), f).map(p => p.name).sort();
  it("filters by year, branch, interest and offered help", () => {
    expect(list({ year: "1" })).toEqual(["Arjun Verma", "Nikhil Bansal"]);
    expect(list({ year: "alumni" })).toEqual(["Karan Singh"]);
    expect(list({ interest: "Robotics" })).toEqual(["Arjun Verma", "Dev Mishra"]);
    expect(list({ help: true })).toEqual(["Dev Mishra", "Karan Singh", "Neha Gupta"]);
    expect(list({ q: "arduino" })).toEqual(["Dev Mishra"]);
    expect(list({ branch: "CSE", year: "3" })).toEqual(["Dev Mishra", "Neha Gupta"]);
  });
  it("leaves out me, and anyone who blocked me or whom I blocked", () => {
    expect(list({})).not.toContain("Riya Sharma");
    run(db, "insert into blocks (user_id, blocked_id) values (?, ?), (?, ?)", id("Dev Mishra"), id("Riya Sharma"), id("Riya Sharma"), id("Karan Singh"));
    expect(list({})).not.toContain("Dev Mishra");
    expect(list({})).not.toContain("Karan Singh");
  });
  it("suggests people from my club first, and nobody I already asked", () => {
    const names = () => people.suggestPeople(db, who("Riya Sharma")).map(p => p.name);
    expect(names()[0]).toBe("Neha Gupta");
    ask("Riya Sharma", "Neha Gupta");
    expect(names()).not.toContain("Neha Gupta");
    expect(people.suggestPeople(db, who("Pooja Yadav"))).toEqual([]);
  });
  it("lists only accepted connections, for both people", () => {
    ask("Riya Sharma", "Arjun Verma");
    expect(people.myPeople(db, who("Riya Sharma"))).toEqual([]);
    answer("Arjun Verma", "accept");
    expect(people.myPeople(db, who("Riya Sharma")).map(p => p.name)).toEqual(["Arjun Verma"]);
    expect(people.myPeople(db, who("Arjun Verma")).map(p => p.name)).toEqual(["Riya Sharma"]);
  });
  it("accepts only interests from the list, at most six", () => {
    const f = (...i: string[]) => { const x = form({ name: "Riya Sharma", bio: "", branch: "CSE", year: 2 }); i.forEach(v => x.append("interests", v)); return x; };
    people.updateProfile(db, who("Riya Sharma"), f("Music", "Coding"));
    expect(who("Riya Sharma").user.interests).toBe('["Music","Coding"]');
    expect(() => people.updateProfile(db, who("Riya Sharma"), f("Hacking exams"))).toThrow();
    expect(() => people.updateProfile(db, who("Riya Sharma"), f("Music", "Coding", "Art", "Dance", "Drama", "Debate", "Sports"))).toThrow(/up to 6/);
  });
});

describe("profiles of people who are not in search", () => {
  beforeEach(() => { run(db, "update users set listed = 0"); for (const t of ["team_members", "plan_members", "listings", "placements"]) run(db, `delete from ${t}`); });
  const open = (viewer: string, person: string) => !!people.findPerson(db, who(viewer), id(person));
  it("open for someone who can read a chat they wrote in", () => {
    expect(open("Riya Sharma", "Karan Singh")).toBe(true); // wrote in Alumni
    run(db, "delete from messages");
    expect(open("Riya Sharma", "Karan Singh")).toBe(false);
    sendMessage(db, who("Arjun Verma"), "year-1", { body: "Only first years read this" });
    expect(open("Riya Sharma", "Arjun Verma")).toBe(false);
  });
  it("open from a team page, which already shows their name, until the council removes the team", () => {
    run(db, "delete from messages");
    expect(open("Riya Sharma", "Arjun Verma")).toBe(false);
    run(db, "insert into team_members (team_id, user_id, status) values (1, ?, 'in')", id("Arjun Verma"));
    expect(open("Riya Sharma", "Arjun Verma")).toBe(true);
    expect(open("Pooja Yadav", "Arjun Verma")).toBe(false);
    run(db, "update teams set status = 'removed'");
    expect(open("Riya Sharma", "Arjun Verma")).toBe(false);
  });
  it("stay closed after a suspension", () => {
    run(db, "update users set suspended = 1 where name = 'Karan Singh'");
    expect(open("Riya Sharma", "Karan Singh")).toBe(false);
  });
});

describe("asking to talk", () => {
  it("accepts instead of asking twice when the other person has already asked", () => {
    ask("Riya Sharma", "Arjun Verma");
    expect(() => ask("Riya Sharma", "Arjun Verma")).toThrow(/already asked/);
    expect(ask("Arjun Verma", "Riya Sharma")).toMatch(/connected/);
    expect(talks()).toBe(1);
    expect(people.talkState(db, who("Riya Sharma"), id("Arjun Verma")).talk).toBe("open");
  });
  it("only the person who was asked can answer, once", () => {
    ask("Riya Sharma", "Arjun Verma");
    const { slug } = people.talkRequests(db, who("Arjun Verma"))[0];
    for (const name of ["Riya Sharma", "Aditi Rao", "Platform Admin"]) expect(() => people.answerTalk(db, who(name), form({ slug, answer: "accept" })), name).toThrow(/permission/);
    answer("Arjun Verma", "accept");
    expect(() => people.answerTalk(db, who("Arjun Verma"), form({ slug, answer: "decline" }))).toThrow(/already answered/);
  });
  it("cannot be repeated after a decline, but the one who declined may ask later", () => {
    ask("Riya Sharma", "Arjun Verma");
    answer("Arjun Verma", "decline");
    expect(() => ask("Riya Sharma", "Arjun Verma")).toThrow(/can't ask this person again/);
    expect(ask("Arjun Verma", "Riya Sharma")).toMatch(/Request sent/);
    expect(talks()).toBe(1);
    expect(people.talkState(db, who("Arjun Verma"), id("Riya Sharma")).talk).toBe("asked");
  });
  it("is refused for blocked people, oneself and unconfirmed accounts", () => {
    people.blockPerson(db, who("Arjun Verma"), form({ id: id("Riya Sharma") }));
    expect(() => ask("Riya Sharma", "Arjun Verma")).toThrow(/can't send/);
    expect(() => ask("Arjun Verma", "Riya Sharma")).toThrow(/Unblock/);
    expect(() => ask("Riya Sharma", "Riya Sharma")).toThrow(/can't send/);
    expect(() => ask("Pooja Yadav", "Riya Sharma")).toThrow(/can't send/);
    expect(() => ask("Riya Sharma", "Pooja Yadav")).toThrow(/can't send/);
    expect(talks()).toBe(0);
  });
  it("Home does not count a request from a suspended person", () => {
    const waiting = () => todos(db, who("Arjun Verma")).filter(t => /connect with you/.test(t.text)).length;
    ask("Riya Sharma", "Arjun Verma");
    expect(waiting()).toBe(1);
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(waiting()).toBe(0);
  });
  it("blocking someone also turns down their waiting request", () => {
    ask("Riya Sharma", "Arjun Verma");
    people.blockPerson(db, who("Arjun Verma"), form({ id: id("Riya Sharma") }));
    expect(people.talkRequests(db, who("Arjun Verma"))).toEqual([]);
  });
  it("allows five waiting requests at a time", () => {
    for (const n of ["Aditi Rao", "Mohit Saxena", "Sana Ali", "Dev Mishra", "Neha Gupta"]) ask("Riya Sharma", n);
    expect(() => ask("Riya Sharma", "Arjun Verma")).toThrow(/5 requests/);
    answer("Neha Gupta", "accept");
    ask("Riya Sharma", "Arjun Verma");
  });
});

describe("my account", () => {
  const profile = { name: "Riya Sharma", bio: "Singer", branch: "CSE", listed: "on" };
  it("lets a student choose a year from 1 to 4 and records the change", () => {
    for (const year of ["0", "5", "alumni", ""]) expect(() => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year })), year).toThrow(/year/);
    expect(() => people.updateProfile(db, who("Riya Sharma"), form(profile))).toThrow(/year/);
    const move = (year: string) => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year }));
    // Someone who joined in this academic year has just been checked.
    expect(() => move("3")).toThrow(/move up one year/);
    run(db, "update users set created_at = '2020-08-01' where name = 'Riya Sharma'");
    expect(() => move("4")).toThrow(/move up one year/);
    move("3");
    expect(() => move("4")).toThrow(/move up one year/); // once in an academic year
    expect(channelFor(db, who("Riya Sharma"), "year-4")).toBeNull();
    expect(who("Riya Sharma").user).toMatchObject({ year: 3, bio: "Singer", listed: 1 });
    expect(one(db, "select 1 from audit_log where action = 'Changed own year' and detail = '2 to 3'")).toBeTruthy();
  });
  it("does not let a confirmed student walk into another branch's chats", () => {
    expect(() => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year: "2", branch: "ECE" }))).toThrow(/confirmed by the student council/);
    expect(channelFor(db, who("Riya Sharma"), "branch-ece")).toBeNull();
    // Before the council has looked, a wrong choice can still be corrected.
    people.updateProfile(db, who("Pooja Yadav"), form({ ...profile, name: "Pooja Yadav", year: "1", branch: "ME" }));
    expect(who("Pooja Yadav").user.branch).toBe("ME");
    // Someone confirmed in a course that has since ended can still save the rest of the profile.
    run(db, "update users set branch = 'IT' where name = 'Dev Mishra'");
    people.updateProfile(db, who("Dev Mishra"), form({ ...profile, name: "Dev Mishra", year: "3", branch: "IT" }));
    for (const branch of ["IT", "Other", "x"]) expect(() => people.updateProfile(db, who("Pooja Yadav"), form({ ...profile, year: "1", branch }))).toThrow(/Choose your branch/);
  });
  it("knows that MBA, MCA and MTech end after two years", () => {
    const mba = { ...profile, name: "Nikhil Bansal", branch: "MBA" };
    expect(() => people.updateProfile(db, who("Nikhil Bansal"), form({ ...mba, year: "3" }))).toThrow(/2-year course/);
    run(db, "update users set created_at = '2020-08-01' where name = 'Nikhil Bansal'");
    people.updateProfile(db, who("Nikhil Bansal"), form({ ...mba, year: "2" }));
    expect(who("Nikhil Bansal").user.year).toBe(2);
  });
  it("does not let a confirmed person take another name", () => {
    for (const name of ["Riya Sharma", "Karan Singh"]) expect(() => people.updateProfile(db, who(name), form({ ...profile, name: "Aditi Rao", year: "2", branch: who(name).user.branch })), name).toThrow(/name was checked/);
    people.updateProfile(db, who("Pooja Yadav"), form({ ...profile, name: "Pooja S Yadav", year: String(who("Pooja Yadav").user.year), branch: who("Pooja Yadav").user.branch }));
    expect(who("Pooja S Yadav").user.verified).toBe(0);
  });
  it("does not let a senior move into a junior year's chat", () => {
    expect(() => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year: "1" }))).toThrow(/move up/);
    expect(who("Riya Sharma").user.year).toBe(2);
  });
  it("gives alumni no year, and changes nothing but the profile", () => {
    people.updateProfile(db, who("Karan Singh"), form({ ...profile, name: "Karan Singh", year: "1", verified: 1, kind: "student", email: "x@y.z" }));
    expect(who("Karan Singh").user).toMatchObject({ year: null, kind: "alumni", email: "karan.singh@sample.test" });
  });
  it("refuses a long bio and a suspended account", () => {
    expect(() => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year: 2, bio: "x".repeat(301) }))).toThrow(/300/);
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(() => people.updateProfile(db, who("Riya Sharma"), form({ ...profile, year: 2 }))).toThrow(/suspended/);
  });
  it("exports only the person's own rows, without the password", () => {
    run(db, "update users set password_hash = 'hash-of-' || id");
    ask("Riya Sharma", "Arjun Verma"); ask("Dev Mishra", "Riya Sharma");
    const me = id("Riya Sharma"), data = people.exportData(db, who("Riya Sharma")), text = JSON.stringify(data);
    expect(text).not.toMatch(/hash|token/);
    expect(text.match(/[\w.]+@[\w.]+/g)).toEqual(["riya.sharma@sample.test"]);
    const owner = ["user_id", "owner_id", "from_id", "reporter_id", "uploaded_by", "created_by", "author_id"];
    for (const [table, rows] of Object.entries(data)) if (Array.isArray(rows)) for (const r of rows) expect(r[owner.find(k => k in r)!], table).toBe(me);
    expect(data.messages).toHaveLength(1);
    expect(data.talks).toHaveLength(1);
  });
  it("marks only one's own alerts as read", () => {
    const last = one<{ id: number }>(db, "select max(id) id from notifications")!.id;
    markAlertsRead(db, who("Riya Sharma"), [last]);
    expect(alertsOf(db, who("Arjun Verma"))[0].read).toBe(0);
    markAlertsRead(db, who("Arjun Verma"), [last]);
    expect(alertsOf(db, who("Arjun Verma"))[0].read).toBe(1);
  });
});

describe("what a person keeps to fewer people", () => {
  const RIYA = "Riya Sharma", DEV = "Dev Mishra", NEHA = "Neha Gupta";
  const seen = (viewer: string) => people.findPerson(db, who(viewer), id(DEV))!;
  const row = (viewer: string) => people.findPeople(db, who(viewer), { q: "Dev Mishra" })[0];
  beforeEach(() => share(DEV, {}, { bio: "I build drones", city: "Kanpur", birthday: "03-14" }));
  it("starts with birthday and city hidden from everyone, the council included", () => {
    for (const v of [RIYA, "Aditi Rao", "Platform Admin"]) { expect(seen(v)).toMatchObject({ bio: "I build drones", city: "", birthday: "" }); expect(row(v).city).toBe(""); }
    expect(seen(DEV)).toMatchObject({ city: "Kanpur", birthday: "03-14" });
  });
  it("opens each detail only to the chosen people, in the profile, the list and the filters", () => {
    share(DEV, { bio: "connections", city: "connections", birthday: "connections", interests: "connections", clubs: "connections" });
    expect(seen(RIYA)).toMatchObject({ bio: "", city: "", birthday: "", interests: "[]" });
    expect(row(RIYA)).toMatchObject({ city: "", interests: [], clubs: null, shared: 0 });
    expect(people.findPeople(db, who(RIYA), { interest: "Robotics" }).map(p => p.name)).toEqual(["Arjun Verma"]);
    connect(RIYA, DEV);
    expect(seen(RIYA)).toMatchObject({ bio: "I build drones", city: "Kanpur", birthday: "03-14" });
    expect(row(RIYA)).toMatchObject({ city: "Kanpur", interests: ["Robotics", "Coding"], clubs: "Robotics" });
    share(DEV, { bio: "circle", city: "me" });
    expect(seen(RIYA)).toMatchObject({ bio: "", city: "" });
    run(db, "insert into circle (owner_id, member_id) values (?, ?)", id(DEV), id(RIYA));
    expect(seen(RIYA)).toMatchObject({ bio: "I build drones", city: "" });
  });
  it("hides a club membership, and never a post that the club page shows", () => {
    const roles = (name: string) => people.rolesSeenBy(db, who("Arjun Verma"), id(name)).map(r => r.role);
    expect(roles(RIYA)).toEqual(["member"]);
    share(RIYA, { clubs: "me" }); share(DEV, { clubs: "me" });
    expect(roles(RIYA)).toEqual([]);
    expect(roles(DEV)).toEqual(["coordinator"]);
  });
  it("says that two people share a city only when both let the other see it", () => {
    const same = () => people.suggestPeople(db, who(RIYA)).find(p => p.name === DEV)!.same_city;
    share(DEV, { city: "everyone" }); share(RIYA, {}, { city: "kanpur" });
    expect(same()).toBe(0);
    share(RIYA, { city: "everyone" });
    expect(same()).toBe(1);
    share(DEV, { city: "me" });
    expect(same()).toBe(0);
  });
  it("leaves only the name for someone who was blocked, so that they can still report", () => {
    share(DEV, { city: "everyone" });
    people.blockPerson(db, who(DEV), form({ id: id(RIYA) }));
    expect(seen(RIYA)).toMatchObject({ name: DEV, bio: "", city: "", headline: "", can_help: "", interests: "[]" });
    expect(row(RIYA)).toBeUndefined();
  });
  it("blocking ends the connection in both lists and empties both circles", () => {
    connect(RIYA, DEV);
    run(db, "insert into circle (owner_id, member_id) values (?1, ?2), (?2, ?1)", id(DEV), id(RIYA));
    people.blockPerson(db, who(DEV), form({ id: id(RIYA) }));
    for (const n of [RIYA, DEV]) expect(people.myPeople(db, who(n))).toEqual([]);
    expect(all(db, "select 1 from circle where owner_id in (?1, ?2)", id(DEV), id(RIYA))).toEqual([]);
  });
  it("lets a person choose who may ask to connect", () => {
    const asks = (from: string) => () => ask(from, DEV), suggested = (name: string) => people.suggestPeople(db, who(name)).some(p => p.name === DEV);
    share(DEV, {}, { asks_from: "nobody" });
    expect(asks(NEHA)).toThrow(/does not take requests/); expect(suggested(NEHA)).toBe(false);
    share(DEV, {}, { asks_from: "same" });
    expect(asks("Arjun Verma")).toThrow(/does not take requests/); // another branch, no club in common
    expect(asks("Kavya Nair")()).toMatch(/Request sent/); // same club
    expect(asks(NEHA)()).toMatch(/Request sent/); // same branch
    // Someone who takes no requests can still ask, and get a yes.
    run(db, "delete from talks"); ask(DEV, "Arjun Verma");
    expect(ask("Arjun Verma", DEV)).toMatch(/connected/);
  });
});

describe("city, birthday and choices", () => {
  const save = (o: Record<string, string>) => people.updateDetails(db, who("Riya Sharma"), form(o));
  it("keeps what the form did not send", () => {
    save({ city: "  Agra ", see_city: "connections" });
    save({ day: "29", month: "2", see_birthday: "circle", asks_from: "same" });
    const u = who("Riya Sharma").user;
    expect(u).toMatchObject({ city: "Agra", birthday: "02-29", asks_from: "same" });
    expect(JSON.parse(u.privacy)).toEqual({ birthday: "circle", city: "connections", bio: "everyone", clubs: "everyone", interests: "everyone" });
    save({ day: "", month: "" });
    expect(who("Riya Sharma").user.birthday).toBe("");
  });
  it("refuses days that do not exist, numbers in a city and unknown choices", () => {
    for (const [day, month] of [["31", "4"], ["30", "2"], ["1", ""], ["", "5"], ["0", "1"], ["1", "13"], ["x", "y"]]) expect(() => save({ day, month }), `${day}/${month}`).toThrow(/exist/);
    expect(() => save({ city: "Call 9876543210" })).toThrow(/name of the city/);
    expect(() => save({ see_city: "council" })).toThrow(/who can see/);
    expect(() => save({ asks_from: "x" })).toThrow(/who can ask/);
  });
});

describe("corrections and women-only plans", () => {
  const RIYA = "Riya Sharma", GS = "Aditi Rao";
  const fix = (name: string, o = {}) => people.askCorrection(db, who(name), form({ branch: "ECE", year: 1, reason: "I chose the wrong one", ...o }));
  const change = () => one<{ id: number }>(db, "select max(id) id from detail_changes")!.id;
  it("one open request at a time, and nothing changes before the council says yes", () => {
    // Alumni can correct their name only.
    expect(() => fix("Karan Singh")).toThrow(/already says/);
    fix("Karan Singh", { name: "Karan P Singh" });
    people.decideDetailChange(db, who(GS), change(), true);
    expect(who("Karan P Singh").user).toMatchObject({ kind: "alumni", year: null, branch: one<User>(db, "select branch from users where name = 'Karan P Singh'")!.branch });
    expect(one(db, "select detail from audit_log where action = 'Corrected name'")).toMatchObject({ detail: expect.stringContaining("Karan Singh to Karan P Singh") });
    expect(() => fix(RIYA, { branch: "MBA", year: 3 })).toThrow(/2-year/);
    expect(() => fix(RIYA, { branch: "CSE", year: 2 })).toThrow(/already says/);
    fix(RIYA);
    expect(() => fix(RIYA)).toThrow(/already asked/);
    expect(who(RIYA).user).toMatchObject({ branch: "CSE", year: 2 });
  });
  it("only the council reads and decides, never about oneself, and only once", () => {
    fix(RIYA);
    for (const n of [RIYA, "Dev Mishra", "Pooja Yadav"]) {
      expect(() => people.openCorrections(db, who(n)), n).toThrow(/permission/);
      expect(() => people.decideDetailChange(db, who(n), change(), true), n).toThrow(/permission/);
    }
    expect(people.openCorrections(db, who(GS))).toMatchObject([{ name: RIYA, to_branch: "ECE", to_year: 1 }]);
    people.decideDetailChange(db, who(GS), change(), true);
    expect(who(RIYA).user).toMatchObject({ branch: "ECE", year: 1 });
    expect(channelFor(db, who(RIYA), "branch-cse")).toBeNull();
    expect(alertsOf(db, who(RIYA))[0].text).toMatch(/corrected/);
    expect(one(db, "select detail from audit_log where action = 'Corrected branch or year'")).toEqual({ detail: "CSE 2 to ECE 1" });
    expect(() => people.decideDetailChange(db, who(GS), change(), false)).toThrow(/already decided/);
    fix("Sana Ali");
    expect(() => people.decideDetailChange(db, who("Sana Ali"), change(), true)).toThrow(/your own/);
    expect(people.openCorrections(db, who("Sana Ali"))).toEqual([]);
    people.decideDetailChange(db, who(GS), change(), false);
    expect(who("Sana Ali").user).toMatchObject({ branch: "ME", year: 3 });
  });
  it("women-only plans open only after someone else in the council says yes, and no profile shows it", () => {
    const want = (name: string, w = "yes") => people.setWomenOnly(db, who(name), form({ want: w }));
    expect(() => want("Pooja Yadav")).toThrow(/confirm/);
    want(RIYA);
    expect(() => want(RIYA)).toThrow(/already asked/);
    for (const n of [RIYA, "Dev Mishra"]) { expect(() => people.decideWomen(db, who(n), id(RIYA), true)).toThrow(/permission/); expect(() => people.openWomenAsks(db, who(n))).toThrow(/permission/); }
    expect(JSON.stringify([people.findPerson(db, who("Neha Gupta"), id(RIYA)), people.findPeople(db, who("Neha Gupta"), { q: "Riya" })])).not.toMatch(/women|asked/);
    people.decideWomen(db, who(GS), id(RIYA), true);
    expect(who(RIYA).user.women).toBe("yes");
    expect(() => people.decideWomen(db, who(GS), id(RIYA), true)).toThrow(/already decided/);
    want(RIYA, "no");
    expect(who(RIYA).user.women).toBe("");
    want(GS);
    expect(() => people.decideWomen(db, who(GS), id(GS), true)).toThrow(/your own/);
    people.decideWomen(db, who("Mohit Saxena"), id(GS), false);
    expect(who(GS).user.women).toBe("");
  });
});

describe("deleting an account", () => {
  const remove = (name: string, confirm = "DELETE") => people.deleteAccount(db, who(name), form({ confirm }));
  it("needs the word DELETE", () => {
    expect(() => remove("Riya Sharma", "delete")).toThrow(/DELETE/);
    expect(who("Riya Sharma").user.verified).toBe(1);
  });
  it("erases what is personal, ends sessions and takes messages down", () => {
    const me = id("Arjun Verma");
    run(db, "update users set password_hash = 'x', bio = 'hello', phone = '+919876543210', city = 'Agra', birthday = '01-02', women = 'yes' where id = ?", me);
    run(db, "insert into circle (owner_id, member_id) values (1, ?1), (?1, 1)", me);
    run(db, "insert into moments (user_id, body, audience, expires_at) values (?, 'hi', 'everyone', datetime('now', '+1 day'))", me);
    run(db, "insert into sessions (token, user_id, expires_at) values ('t', ?, '2999-01-01')", me);
    ask("Arjun Verma", "Riya Sharma");
    remove("Arjun Verma");
    const u = one<User>(db, "select * from users where id = ?", me)!;
    expect(u).toMatchObject({ name: "Deleted account", email: `deleted-${me}@deleted.invalid`, password_hash: null, bio: "", phone: "", city: "", birthday: "", women: "", listed: 0, verified: 0, suspended: 1 });
    for (const t of ["roles", "sessions", "follows", "applications", "rsvps", "saved_papers", "notifications", "blocks"]) expect(all(db, `select 1 from ${t} where user_id = ?`, me), t).toEqual([]);
    expect(all(db, "select 1 from circle where ? in (owner_id, member_id)", me)).toEqual([]);
    expect(all(db, "select 1 from moments where user_id = ? and datetime(expires_at) > datetime('now')", me)).toEqual([]);
    expect(all(db, "select 1 from messages where user_id = ? and hidden = 0", me)).toEqual([]);
    expect(people.talkRequests(db, who("Riya Sharma"))).toEqual([]);
    expect(one(db, "select 1 from audit_log where actor_id = ? and action = 'Deleted own account'", me)).toBeTruthy();
    expect(canUseChannel(loadViewer(db, me), one(db, "select * from channels where slug = 'general'")!)).toBe(false);
  });
  it("leaves no row in the newer tables, and names the photo files to delete", () => {
    const me = id("Arjun Verma"), [one_, two] = ["a", "b"].map(c => c.repeat(32) + ".webp");
    const audition = one<{ id: number }>(db, "select id from auditions limit 1")!.id;
    run(db, "delete from applications where user_id = ?", me);
    run(db, "update auditions set form = ? where id = ?", JSON.stringify([{ id: "q0", type: "photo", label: "Your work" }]), audition);
    const ap = run(db, "insert into applications (audition_id, user_id, role, answers, decision, decision_note, came) values (?, ?, 'Any', ?, 'selected', 'secret note', 1)", audition, me, JSON.stringify({ q0: one_ })).lastInsertRowid;
    run(db, "insert into application_marks (application_id, user_id, stars) values (?, ?, 3)", Number(ap), me);
    run(db, "delete from hostel_members where user_id = ?", me);
    run(db, "insert into hostel_members (user_id, hostel_id) select ?, min(id) from hostels", me);
    run(db, "insert into hostel_issues (hostel_id, user_id, kind, place, text) select min(id), ?, 'water', 'Room 12', 'x' from hostels", me);
    run(db, "insert into listings (user_id, kind, title, photo) values (?, 'found', 'Bottle', ?)", me, two);
    expect(people.accountPhotos(db, me).sort()).toEqual([one_, two]);
    // The copy of my data must not tell the result before the club sends it.
    const mine = people.exportData(db, who("Arjun Verma")).applications as object[];
    expect(mine).toHaveLength(1);
    for (const k of ["decision", "decision_note", "came"]) expect(mine[0]).not.toHaveProperty(k);
    expect(JSON.stringify(people.exportData(db, who("Arjun Verma")))).not.toContain("secret note");
    remove("Arjun Verma");
    for (const t of ["applications", "application_marks", "hostel_members", "hostel_issues", "issue_votes", "mess_ratings", "plan_members", "fest_helpers", "detail_changes", "email_codes"]) expect(all(db, `select 1 from ${t} where user_id = ?`, me), t).toEqual([]);
    expect(people.accountPhotos(db, me)).toEqual([]);
  });
  it("closes every private talk, and takes journeys, teams and unapproved papers along", () => {
    const me = id("Arjun Verma"), talk = () => one<{ status: string }>(db, "select status from talks where ? in (from_id, to_id)", me)!.status;
    run(db, "delete from talks"); ask("Arjun Verma", "Riya Sharma"); answer("Riya Sharma", "accept");
    expect(talk()).toBe("accepted");
    const ch = Number(run(db, "insert into channels (slug, name, kind) values ('plan-x', 'To Agra', 'plan')").lastInsertRowid);
    run(db, "insert into plans (kind, type, title, about, from_place, to_place, on_date, at_time, number, meet, created_by, channel_id) values ('journey', 'home', 'To Agra', 'secret', 'Nagpur', 'Agra', '2099-01-01', '07:00', '12345', 'Gate 1', ?, ?)", me, ch);
    run(db, "insert into teams (title, about, kind, places, closes_on, created_by, channel_id) values ('My secret team', 'secret', 'Project', 2, '2099-01-01', ?, ?)", me, ch);
    for (const [s, f] of [["pending", "a.pdf"], ["approved", "b.pdf"]]) run(db, "insert into papers (subject, branch, semester, exam_type, year, file_name, uploaded_by, status) values ('X', 'CSE', 1, 'CT1', 2025, ?, ?, ?)", f, me, s);
    expect(people.accountPapers(db, me)).toEqual(["a.pdf"]);
    remove("Arjun Verma");
    expect(talk()).toBe("declined");
    expect(one<User>(db, "select * from users where id = ?", me)!.email_ok).toBe(0);
    expect(JSON.stringify([all(db, "select * from plans where created_by = ?", me), all(db, "select * from teams where created_by = ?", me), one(db, "select * from channels where id = ?", ch)])).not.toMatch(/Agra|secret|12345|Gate 1|07:00/);
    expect(all(db, "select file_name from papers where uploaded_by = ?", me)).toEqual([{ file_name: "b.pdf" }]);
  });
  it("is refused for the last platform admin and the last General Secretary", () => {
    expect(() => remove("Platform Admin")).toThrow(/only active platform admin/);
    expect(() => remove("Aditi Rao")).toThrow(/only active General Secretary/);
    // A second post that has ended, or that a suspended person holds, does not count.
    run(db, "insert into roles (user_id, role, ends_at) values (6, 'admin', '2025-01-01')");
    run(db, "insert into roles (user_id, role) values (7, 'admin')");
    run(db, "update users set suspended = 1 where id = 7");
    expect(() => remove("Platform Admin")).toThrow(/only active platform admin/);
    run(db, "update users set suspended = 0 where id = 7");
    remove("Platform Admin");
  });
});
