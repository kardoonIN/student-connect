import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB, type Event, type Role } from "./db";
import { createEvent } from "./events";
import { addDays, todayIST } from "./format";
import { postNotice } from "./notices";
import { proposeClub } from "./clubs";
import { isClassRep, isCoordinator, isCouncil, isHead, loadViewer, runsHostel, runsMess } from "./permissions";
import * as r from "./roles";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const club = (slug: string) => one<{ id: number }>(db, "select id from clubs where slug = ?", slug)!.id;
const hostel = (slug: string) => one<{ id: number }>(db, "select id from hostels where slug = ?", slug)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const GS = "Aditi Rao", SPORTS = "Vikram Chauhan", TECH = "Tara Srivastava", JS = "Mohit Saxena", ADMIN = "Platform Admin", RIYA = "Riya Sharma", DEV = "Dev Mishra", POOJA = "Pooja Yadav", MEERA = "Meera Joshi", ROHAN = "Rohan Das";
const role = (name: string) => one<Role>(db, "select * from roles where user_id = ? order by id desc", id(name))!;
const told = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? order by id", id(name)).map(n => n.text).join(" | ");
const give = (by: string, to: string, post: string, more = {}) => r.giveRole(db, who(by), { id: id(to), post, ...more });
const robotics = () => `coordinator:${club("robotics")}`;
beforeEach(() => { db = openDb(":memory:"); });

describe("giving a post", () => {
  it("lasts till the end of its last day, tells the person, is recorded, and is given once", () => {
    const end = addDays(todayIST(), 30);
    expect(give(TECH, RIYA, robotics(), { ends_on: end })).toBe("Riya Sharma is now Coordinator, Robotics.");
    expect(isCoordinator(who(RIYA), club("robotics"))).toBe(true);
    expect(role(RIYA)).toMatchObject({ ends_at: `${end} 18:29:59`, wing: null });
    expect(told(RIYA)).toMatch(/Coordinator, Robotics/);
    expect(one(db, "select action, actor_id, target from audit_log order by id desc")).toEqual({ action: "Gave role", actor_id: id(TECH), target: `user ${id(RIYA)}` });
    expect(() => give(TECH, RIYA, robotics())).toThrow(/already has/);
  });
  it("refuses the wrong wing and says who looks after it", () => {
    for (const by of [GS, SPORTS]) expect(() => give(by, RIYA, robotics())).toThrow(/Technical.*looks after this. General Secretary: Tara Srivastava/);
    expect(() => give(GS, RIYA, "joint_secretary:sports")).toThrow(/Sports wing.*Vikram Chauhan/);
    expect(isCoordinator(who(RIYA), club("robotics"))).toBe(false);
    give(GS, RIYA, "joint_secretary:cultural");
    expect(role(RIYA).wing).toBe("cultural");
  });
  it("only the platform admin gives a General Secretary's post, and it covers one wing", () => {
    for (const by of [GS, JS]) expect(() => give(by, RIYA, "general_secretary:sports")).toThrow(/platform admin/);
    give(ADMIN, RIYA, "general_secretary:sports");
    expect(isHead(who(RIYA))).toBe(true);
    expect(() => give(RIYA, DEV, `coordinator:${club("sargam")}`)).toThrow(/Arts and Cultural/);
  });
  it("nobody gives a post to themselves, and nobody can make an admin", () => {
    expect(() => give(TECH, TECH, robotics())).toThrow(/yourself/);
    expect(() => give(ADMIN, ADMIN, "general_secretary:sports")).toThrow(/yourself/);
    for (const post of ["admin", "admin:sports", "member", "core:1", "general_secretary", "general_secretary:all", "joint_secretary:toString", "coordinator:9999", "class_rep:MBA:3", "mess_secretary:0", ""])
      expect(() => give(ADMIN, RIYA, post), post).toThrow(/Choose a post/);
    expect(all(db, "select 1 from roles where role = 'admin'")).toHaveLength(1);
  });
  it("students, coordinators and class representatives give nothing", () => {
    for (const by of [RIYA, DEV, "Harsh Pandey", POOJA]) for (const post of ["joint_secretary:technical", "general_secretary:technical", robotics(), "class_rep:CSE:2"])
      expect(() => give(by, "Kavya Nair", post), `${by} ${post}`).toThrow(/permission/);
    expect(() => r.holders(db, who(DEV))).toThrow(/permission/);
  });
  it("refuses unconfirmed and suspended people, past dates, and a suspended giver", () => {
    run(db, "update users set suspended = 1 where name = ?", RIYA);
    for (const to of [POOJA, RIYA]) expect(() => give(TECH, to, robotics())).toThrow(/confirmed/);
    expect(() => give(TECH, "Kavya Nair", robotics(), { ends_on: "2020-01-01" })).toThrow(/past/);
    run(db, "update users set suspended = 1 where name = ?", TECH);
    expect(() => give(TECH, "Kavya Nair", robotics())).toThrow(/permission/);
  });
  it("a class representative comes from the class, and any council member can choose one", () => {
    expect(() => give(JS, DEV, "class_rep:CSE:2")).toThrow(/this class/);
    give(JS, RIYA, "class_rep:CSE:2");
    expect(isClassRep(who(RIYA), "CSE", 2)).toBe(true);
    const post = r.readPost(db, "class_rep:CSE:2")!;
    expect(r.findFor(db, who(JS), post, "").map(p => p.name)).toEqual(["Harsh Pandey", RIYA]);
  });
  it("a mess secretary gives only the mess member post, only in their hostel, to people who live there", () => {
    const mine = hostel("ganga"), other = hostel("narmada");
    expect(() => give(ROHAN, DEV, `mess_secretary:${mine}`)).toThrow(/General Secretary/);
    expect(() => give(ROHAN, DEV, `mess_member:${other}`)).toThrow();
    expect(() => give(ROHAN, RIYA, `mess_member:${mine}`)).toThrow(/lives in this hostel/);
    expect(() => give(JS, DEV, `mess_member:${mine}`)).toThrow();
    give(ROHAN, DEV, `mess_member:${mine}`);
    expect([runsMess(who(DEV), mine), runsMess(who(DEV), other), runsHostel(who(DEV), mine)]).toEqual([true, false, false]);
    expect(r.findFor(db, who(ROHAN), r.readPost(db, `mess_member:${mine}`)!, "").map(p => p.name)).toEqual(["Arjun Verma", DEV, "Farhan Khan"]);
  });
});

describe("seeing posts", () => {
  it("a mess secretary sees only their own hostel, and a Joint Secretary no hostels", () => {
    expect(r.holders(db, who(MEERA)).map(h => h.key)).toEqual([`mess_secretary:${hostel("narmada")}`]);
    expect(r.hostelsFor(db, who(MEERA)).map(h => h.id)).toEqual([hostel("narmada")]);
    expect(r.holders(db, who(JS)).filter(h => h.hostel_id)).toEqual([]);
    expect(r.holders(db, who(JS)).some(h => h.key === "general_secretary:sports")).toBe(true);
    for (const name of [RIYA, POOJA]) expect(() => r.holders(db, who(name))).toThrow(/permission/);
  });
  it("finds people only for someone who may give the post, and never shows an email", () => {
    const post = r.readPost(db, robotics())!;
    expect(() => r.findFor(db, who(GS), post, "Riya")).toThrow(/Technical/);
    expect(r.findFor(db, who(TECH), post, "r")).toEqual([]);
    expect(r.findFor(db, who(TECH), post, "%%")).toEqual([]);
    expect(r.findFor(db, who(TECH), post, "Pooja")).toEqual([]);
    expect(r.findFor(db, who(TECH), post, "Tara")).toEqual([]);
    const found = r.findFor(db, who(TECH), post, "riya");
    expect(found.map(p => p.name)).toEqual([RIYA]);
    expect(JSON.stringify(found)).not.toMatch(/@|phone/);
  });
});

describe("ending and handing over", () => {
  it("ending keeps the row, takes the power away and works once", () => {
    const was = role(DEV);
    r.endRole(db, who(TECH), { id: was.id });
    expect(isCoordinator(who(DEV), club("robotics"))).toBe(false);
    expect(role(DEV)).toMatchObject({ id: was.id, ends_at: expect.any(String) });
    expect(() => r.endRole(db, who(TECH), { id: was.id })).toThrow(/already ended/);
  });
  it("refuses one's own post, another wing's, the admin's, and club members", () => {
    expect(() => r.endRole(db, who(GS), { id: role(GS).id })).toThrow(/own post/);
    expect(() => r.endRole(db, who(GS), { id: role(DEV).id })).toThrow(/Technical/);
    expect(() => r.endRole(db, who(GS), { id: role(JS).id })).toThrow(/Technical/);
    expect(() => r.endRole(db, who(GS), { id: role(SPORTS).id })).toThrow(/platform admin/);
    expect(() => r.endRole(db, who(DEV), { id: role(TECH).id })).toThrow(/permission/);
    const member = one<Role>(db, "select * from roles where role = 'member'")!;
    for (const x of [role(ADMIN).id, member.id]) expect(() => r.endRole(db, who(GS), { id: x })).toThrow(/does not exist/);
    r.endRole(db, who(TECH), { id: role(JS).id });
    expect(isCouncil(who(JS))).toBe(false);
  });
  it("handing over gives the post and ends the old one, both or neither", () => {
    const from = role(DEV).id, end = addDays(todayIST(), 60);
    expect(() => r.handOver(db, who(GS), { from, id: id(RIYA) })).toThrow(/Technical/);
    expect(() => r.handOver(db, who(TECH), { from, id: id(DEV) })).toThrow(/already has/);
    expect(() => r.handOver(db, who(TECH), { from, id: id(POOJA) })).toThrow(/confirmed/);
    expect(isCoordinator(who(DEV), club("robotics"))).toBe(true);
    r.handOver(db, who(TECH), { from, id: id(RIYA), ends_on: end });
    expect([isCoordinator(who(RIYA), club("robotics")), isCoordinator(who(DEV), club("robotics"))]).toEqual([true, false]);
    expect(role(RIYA).ends_at).toBe(`${end} 18:29:59`);
    expect(told(DEV)).toMatch(/Your post has ended: Coordinator, Robotics/);
  });
  it("an old council post for every wing can only be ended, and only by the admin", () => {
    run(db, "insert into roles (user_id, role, title) values (?, 'joint_secretary', 'Joint Secretary')", id(RIYA));
    const old = role(RIYA).id;
    expect(r.holders(db, who(ADMIN)).find(h => h.id === old)?.key).toBe("joint_secretary:all");
    expect(() => r.endRole(db, who(GS), { id: old })).toThrow(/platform admin/);
    expect(() => r.handOver(db, who(ADMIN), { from: old, id: id(DEV) })).toThrow(/Choose a post/);
    r.endRole(db, who(ADMIN), { id: old });
    expect(isCouncil(who(RIYA))).toBe(false);
  });
});

it("a General Secretary's own events, notices and clubs in their wing are live at once; a Joint Secretary's events and clubs wait", () => {
  const event = (by: string) => one<Event>(db, "select * from events where id = ?", createEvent(db, who(by), { club: "", title: "Open evening", about: "Everyone is welcome.", venue: "Main hall", day: addDays(todayIST(), 5), from: "17:00", to: "18:00", anyway: "1" }))!;
  const newClub = (by: string, name: string, wing: string) => one<{ status: string }>(db, "select status from clubs where slug = ?", proposeClub(db, who(by), { name, kind: "Society", wing, tagline: "For everyone", about: "We meet every week and everyone can come.", instagram: "", palette: "neel", texture: "dots", proposal_note: "Run by the council itself." }))!.status;
  for (const [by, wing] of [[GS, "cultural"], [SPORTS, "sports"], [TECH, "technical"]]) {
    expect(event(by), by).toMatchObject({ status: "approved", wing });
    expect(newClub(by, `Own ${wing} club`, wing), by).toBe("active");
    postNotice(db, who(by), { club: "", title: `From ${wing}`, body: "Please read this notice.", audience: "everyone" });
    expect(one(db, "select 1 from notices where title = ?", `From ${wing}`), by).toBeTruthy();
  }
  expect(newClub(GS, "Other wing club", "sports")).toBe("pending");
  expect(event(JS)).toMatchObject({ status: "pending", wing: "technical" });
  expect(newClub(JS, "Joint club", "technical")).toBe("pending");
});
