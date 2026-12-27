import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, todayIST } from "./format";
import { blockPerson } from "./people";
import { loadViewer } from "./permissions";
import * as t from "./teams";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const id = (name: string) => who(name).user.id;
const form = (o: Record<string, string | number>) => { const f = new FormData(); for (const k in o) f.set(k, String(o[k])); return f; };
const alerts = (name: string) => all<{ text: string; link: string }>(db, "select text, link from notifications where user_id = ? order by id", id(name));
const status = () => one<{ status: string }>(db, "select status from teams where id = 1")!.status;
const place = (name: string) => one<{ status: string }>(db, "select status from team_members where team_id = 1 and user_id = ?", id(name))?.status;

// Team 1 is Riya's and has 2 places.
const ask = (name: string, note = "", team = 1) => t.askToJoin(db, who(name), form({ id: team, note }));
const decide = (name: string, answer: "accept" | "decline", by = "Riya Sharma") => t.answerAsk(db, who(by), form({ id: 1, person: id(name), answer }));
const join = (name: string) => { ask(name); return decide(name, "accept"); };
const setOpen = (open: 0 | 1, by = "Riya Sharma", team = 1) => t.setTeamOpen(db, who(by), form({ id: team, open }));
const draft = (o = {}) => ({ title: "Build a weather station", about: "One person who can solder and one who writes C.", kind: "Project", places: "3", closes_on: addDays(todayIST(), 10), ...o });
const start = (name: string, o = {}) => t.createTeam(db, who(name), draft(o));

beforeEach(() => { db = openDb(":memory:"); run(db, "update teams set closes_on = ?", addDays(todayIST(), 10)); });

describe("the list", () => {
  it("shows open teams whose last date has not passed, newest first, by kind and by words", () => {
    const list = (o = {}) => t.openTeams(db, who("Dev Mishra"), o).map(x => x.id);
    expect(list()).toEqual([2, 1]);
    expect(list({ kind: "Sports" })).toEqual([2]);
    expect(list({ q: "databases" })).toEqual([1]);
    expect(list({ limit: 1 })).toEqual([2]);
    run(db, "update teams set closes_on = ? where id = 2", addDays(todayIST(), -1));
    expect(list()).toEqual([1]);
    setOpen(0);
    expect(list()).toEqual([]);
  });
  it.each([["signed out", null], ["not confirmed", "Pooja Yadav"]])("hides everything about people from someone %s", (_, name) => {
    join("Arjun Verma");
    const v = name ? who(name) : null, row = t.getTeam(db, v, 1)!;
    expect(row).toMatchObject({ title: "[Sample] Two people for a hackathon", left: 1, starter: null, people: [], about: "", mine: null, waiting: 0 });
    for (const x of [row, ...t.openTeams(db, v)]) expect(JSON.stringify(x)).not.toMatch(/Riya|Arjun|databases/);
    expect(t.openTeams(db, v, { q: "databases" })).toEqual([]);
  });
  it("knows my teams, my place in them, and who joined", () => {
    ask("Arjun Verma"); join("Dev Mishra");
    expect(t.myTeams(db, who("Riya Sharma"))).toMatchObject([{ id: 1, mine: "starter", waiting: 1, left: 1, people: [{ name: "Dev Mishra" }] }]);
    expect(t.myTeams(db, who("Dev Mishra"))).toMatchObject([{ id: 1, mine: "in", waiting: 0 }]);
    expect(t.myTeams(db, who("Arjun Verma")).map(x => x.id)).toEqual([2]);
    expect(t.getTeam(db, who("Arjun Verma"), 1)!.mine).toBe("asked");
  });
  it("a removed team is gone for everyone, its starter too", () => {
    run(db, "update teams set status = 'removed' where id = 1");
    for (const name of ["Riya Sharma", "Aditi Rao", "Dev Mishra"]) expect(t.getTeam(db, who(name), 1)).toBeNull();
    expect(t.myTeams(db, who("Riya Sharma"))).toEqual([]);
    expect(() => ask("Dev Mishra")).toThrow(/no longer exists/);
    expect(() => setOpen(0)).toThrow(/started this team/);
  });
  it("a team whose starter is suspended takes nobody", () => {
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(t.openTeams(db, who("Dev Mishra")).map(x => x.id)).toEqual([2]);
    expect(() => ask("Dev Mishra")).toThrow(/not looking/);
  });
});

describe("starting a team", () => {
  it("opens it with a group chat that only the starter is in", () => {
    const team = start("Dev Mishra");
    expect(t.getTeam(db, who("Dev Mishra"), team)).toMatchObject({ mine: "starter", left: 3, status: "open", people: [] });
    expect(t.teamChat(db, who("Dev Mishra"), team)).toMatch(/^group-[0-9a-f]{16}$/);
    for (const name of ["Riya Sharma", "Aditi Rao", "Platform Admin"]) expect(t.teamChat(db, who(name), team)).toBeNull();
  });
  it("is only for confirmed people", () => expect(() => start("Pooja Yadav")).toThrow(/confirm your account/));
  it("allows three open teams, also when one is opened again", () => {
    const [a] = [start("Dev Mishra"), start("Dev Mishra"), start("Dev Mishra")];
    expect(() => start("Dev Mishra")).toThrow(/3 open teams/);
    setOpen(0, "Dev Mishra", a); start("Dev Mishra");
    expect(() => setOpen(1, "Dev Mishra", a)).toThrow(/3 open teams/);
  });
  it.each([[{ title: "abc" }, /title/], [{ about: "short" }, /20 letters/], [{ kind: "Party" }, /kind/], [{ places: "0" }, /at least 1/], [{ places: "21" }, /20/], [{ places: "" }, /how many|at least 1/],
    [{ closes_on: addDays(todayIST(), -1) }, /past/], [{ closes_on: addDays(todayIST(), 91) }, /90 days/], [{ closes_on: "soon" }, /last date/]])("refuses %j", (o, why) => {
    expect(() => start("Dev Mishra", o)).toThrow(why);
  });
});

describe("asking to join", () => {
  it("tells the starter once, even if it is taken back and sent again", () => {
    ask("Arjun Verma", "I design screens"); t.leaveTeam(db, who("Arjun Verma"), form({ id: 1 })); ask("Arjun Verma", "I design screens well");
    expect(alerts("Riya Sharma").filter(a => /Arjun Verma wants to join/.test(a.text))).toEqual([{ text: expect.anything(), link: "/team-up/1" }]);
    expect(t.teamAsks(db, who("Riya Sharma"), 1)).toMatchObject([{ name: "Arjun Verma", note: "I design screens well" }]);
  });
  it("shows requests and notes to the starter only, not to members or the council", () => {
    join("Dev Mishra"); ask("Arjun Verma", "secret note");
    for (const name of ["Dev Mishra", "Arjun Verma", "Aditi Rao", "Platform Admin", "Neha Gupta"]) {
      expect(t.teamAsks(db, who(name), 1), name).toEqual([]);
      expect(t.getTeam(db, who(name), 1)!.waiting, name).toBe(0);
      expect(JSON.stringify(t.getTeam(db, who(name), 1)), name).not.toMatch(/secret/);
    }
    expect(t.teamAsks(db, null, 1)).toEqual([]);
  });
  it("refuses unconfirmed people, members, a second request, and the starter", () => {
    expect(() => ask("Pooja Yadav")).toThrow(/confirm your account/);
    expect(() => ask("Riya Sharma")).toThrow(/already in/);
    ask("Dev Mishra");
    expect(() => ask("Dev Mishra")).toThrow(/already asked/);
    decide("Dev Mishra", "accept");
    expect(() => ask("Dev Mishra")).toThrow(/already in/);
    expect(() => ask("Arjun Verma", "x".repeat(301))).toThrow(/300/);
  });
  it("is closed for someone who was declined or removed", () => {
    ask("Arjun Verma"); decide("Arjun Verma", "decline");
    expect(() => ask("Arjun Verma")).toThrow(/again/);
    join("Dev Mishra"); t.removeFromTeam(db, who("Riya Sharma"), form({ id: 1, person: id("Dev Mishra") }));
    expect(() => ask("Dev Mishra")).toThrow(/again/);
  });
  it.each([["Riya Sharma", "Arjun Verma"], ["Arjun Verma", "Riya Sharma"]])("is closed when %s blocked %s, and an older request disappears", (by, other) => {
    ask("Arjun Verma");
    blockPerson(db, who(by), form({ id: id(other) }));
    expect(t.teamAsks(db, who("Riya Sharma"), 1)).toEqual([]);
    expect(t.getTeam(db, who("Riya Sharma"), 1)!.waiting).toBe(0);
    expect(() => decide("Arjun Verma", "accept")).toThrow(/no longer waiting/);
    t.leaveTeam(db, who("Arjun Verma"), form({ id: 1 }));
    // From now on neither the list, a search nor the page shows the team.
    expect(() => ask("Arjun Verma")).toThrow(/no longer exists/);
    expect(t.openTeams(db, who("Arjun Verma")).map(x => x.id)).not.toContain(1);
    expect(t.getTeam(db, who("Arjun Verma"), 1)).toBeNull();
    expect(t.getTeam(db, who("Dev Mishra"), 1)).not.toBeNull();
  });
  it("leaves a blocked member out of the names, but not out of the count", () => {
    join("Dev Mishra");
    blockPerson(db, who("Dev Mishra"), form({ id: id("Arjun Verma") }));
    expect(t.getTeam(db, who("Arjun Verma"), 1)).toMatchObject({ people: [], left: 1 });
    expect(t.getTeam(db, who("Riya Sharma"), 1)!.people.map(p => p.name)).toEqual(["Dev Mishra"]);
  });
  it("is closed when the team is closed or the last date has passed", () => {
    setOpen(0); expect(() => ask("Dev Mishra")).toThrow(/not looking/);
    setOpen(1); run(db, "update teams set closes_on = ?", addDays(todayIST(), -1));
    expect(() => ask("Dev Mishra")).toThrow(/not looking/);
  });
});

describe("running a team", () => {
  it("only the starter answers, removes, closes and opens", () => {
    join("Dev Mishra"); ask("Arjun Verma");
    for (const name of ["Dev Mishra", "Arjun Verma", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) {
      expect(() => decide("Arjun Verma", "accept", name), name).toThrow(/started this team/);
      expect(() => t.removeFromTeam(db, who(name), form({ id: 1, person: id("Dev Mishra") })), name).toThrow(/started this team/);
      expect(() => setOpen(0, name), name).toThrow(/started this team/);
    }
    expect([place("Arjun Verma"), place("Dev Mishra"), status()]).toEqual(["asked", "in", "open"]);
  });
  it("closes by itself when the last place is taken, tells those still waiting, and takes nobody more", () => {
    ask("Karan Singh"); join("Arjun Verma");
    expect(status()).toBe("open");
    expect(join("Dev Mishra")).toMatch(/full/);
    expect(status()).toBe("closed");
    expect(alerts("Karan Singh").at(-1)).toEqual({ text: "“[Sample] Two people for a hackathon” is full now.", link: "/team-up/1" });
    expect(() => decide("Karan Singh", "accept")).toThrow(/full/);
    expect(() => ask("Neha Gupta")).toThrow(/not looking/);
    expect(() => setOpen(1)).toThrow(/full/);
  });
  it("can be opened again after someone leaves, but not after the last date", () => {
    join("Arjun Verma"); join("Dev Mishra");
    expect(t.leaveTeam(db, who("Dev Mishra"), form({ id: 1 }))).toMatch(/left/);
    expect(alerts("Riya Sharma").at(-1)!.text).toMatch(/Dev Mishra left/);
    expect(status()).toBe("closed");
    setOpen(1); setOpen(0);
    run(db, "update teams set closes_on = ? where id = 1", addDays(todayIST(), -1));
    expect(() => setOpen(1)).toThrow(/last date/);
  });
  it("the starter cannot leave or be removed, and outsiders have nothing to leave", () => {
    expect(() => t.leaveTeam(db, who("Riya Sharma"), form({ id: 1 }))).toThrow(/Close it/);
    expect(() => t.removeFromTeam(db, who("Riya Sharma"), form({ id: 1, person: id("Riya Sharma") }))).toThrow(/Close it/);
    expect(() => t.leaveTeam(db, who("Dev Mishra"), form({ id: 1 }))).toThrow(/not in this team/);
  });
  it("tells people when they are accepted, declined or removed, and the group chat follows", () => {
    join("Arjun Verma");
    expect(alerts("Arjun Verma").at(-1)).toMatchObject({ text: expect.stringMatching(/accepted you/), link: "/team-up/1" });
    expect(t.teamChat(db, who("Arjun Verma"), 1)).toBe("group-sample-6");
    t.removeFromTeam(db, who("Riya Sharma"), form({ id: 1, person: id("Arjun Verma") }));
    expect(alerts("Arjun Verma").at(-1)!.text).toMatch(/removed from/);
    expect(t.teamChat(db, who("Arjun Verma"), 1)).toBeNull();
    ask("Dev Mishra"); decide("Dev Mishra", "decline");
    expect(alerts("Dev Mishra").at(-1)!.text).toMatch(/not accepted/);
    expect(t.teamChat(db, who("Dev Mishra"), 1)).toBeNull();
  });
  it("keeps requests off the council's record", () => {
    ask("Arjun Verma", "secret note"); decide("Arjun Verma", "decline"); join("Dev Mishra");
    const log = all<{ action: string; detail: string }>(db, "select action, detail from audit_log where target = 'team 1'");
    expect(log).toEqual([{ action: "Added to team", detail: `user ${id("Dev Mishra")}` }]);
  });
  it("lets the starter open the profile of someone who asked, and everyone that of a member", () => {
    ask("Arjun Verma");
    expect(t.metInTeam(db, who("Riya Sharma"), id("Arjun Verma"))).toBe(true);
    run(db, "delete from team_members where team_id = 2");
    expect(t.metInTeam(db, who("Dev Mishra"), id("Arjun Verma"))).toBe(false);
    decide("Arjun Verma", "accept");
    expect(t.metInTeam(db, who("Dev Mishra"), id("Arjun Verma"))).toBe(true);
  });
});

describe("skills, edits and a match today", () => {
  const edit = (o = {}, by = "Riya Sharma") => t.updateTeam(db, who(by), { ...draft(), id: 1, places: "2", ...o });
  it("keeps up to six skills, without repeats, and finds teams by them", () => {
    const team = start("Dev Mishra", { skills: " Soldering, C ,soldering,, Drawing " });
    expect(t.getTeam(db, who("Arjun Verma"), team)!.skills).toEqual(["soldering", "C", "Drawing"]);
    expect(t.openTeams(db, who("Arjun Verma"), { q: "drawing" }).map(x => x.id)).toEqual([team]);
    expect(() => start("Dev Mishra", { skills: "a,b,c,d,e,f,g" })).toThrow(/up to 6/);
    expect(() => start("Dev Mishra", { skills: "x".repeat(31) })).toThrow(/30/);
  });
  it.each([["signed out", null], ["not confirmed", "Pooja Yadav"]])("hides skills from someone %s", (_, name) => {
    const team = start("Dev Mishra", { skills: "Soldering" }), v = name ? who(name) : null;
    expect(t.getTeam(db, v, team)!.skills).toEqual([]); expect(t.openTeams(db, v, { q: "soldering" })).toEqual([]);
  });
  it("only the starter edits", () => {
    join("Dev Mishra");
    for (const name of ["Dev Mishra", "Arjun Verma", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) expect(() => edit({}, name), name).toThrow(/started this team/);
    edit({ title: "A better title" });
    expect(t.getTeam(db, who("Dev Mishra"), 1)).toMatchObject({ title: "A better title", people: [{ name: "Dev Mishra" }] });
    expect(one(db, "select name from channels where slug = 'group-sample-6'")).toEqual({ name: "A better title" });
  });
  it("an edit can't leave out people who joined, and closes a team that becomes full", () => {
    join("Dev Mishra"); ask("Arjun Verma"); edit({ places: "3" }); join("Karan Singh");
    expect(() => edit({ places: "1" })).toThrow(/2 people have already joined/);
    expect(edit({ places: "2" })).toMatch(/full/); expect(status()).toBe("closed");
    expect(alerts("Arjun Verma").at(-1)!.text).toMatch(/is full now/);
    expect(() => edit({ closes_on: addDays(todayIST(), -1) })).toThrow(/past/);
  });
  it("asks for players today, but not for a time that has passed", () => {
    const now = (o = {}, name = "Dev Mishra") => t.needPlayersToday(db, who(name), { game: "Cricket", places: "2", time: "23:59", place: "Main ground", ...o });
    expect(t.getTeam(db, who("Arjun Verma"), now())).toMatchObject({ title: "2 players for Cricket today", about: "Cricket at 11:59 pm today. Place: Main ground", kind: "Sports", closes_on: todayIST(), left: 2 });
    expect(() => now({ time: "00:00" })).toThrow(/passed/); expect(() => now({ place: "" })).toThrow(/where/); expect(() => now({}, "Pooja Yadav")).toThrow(/confirm your account/);
  });
  it("lists teams I asked to join, for me only", () => {
    ask("Arjun Verma"); expect(t.askedTeams(db, who("Arjun Verma")).map(x => x.id)).toEqual([1]); expect(t.askedTeams(db, who("Riya Sharma"))).toEqual([]);
  });
});
