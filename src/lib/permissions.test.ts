import { beforeEach, describe, expect, it } from "vitest";
import { one, openDb, run, type Audition, type Channel, type DB, type Notice, type Paper, type Talk } from "./db";
import * as p from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const club = (slug: string) => one<{ id: number }>(db, "select id from clubs where slug = ?", slug)!.id;
const channel = (slug: string) => one<Channel>(db, "select * from channels where slug = ?", slug)!;
const who = (name: string) => p.loadViewer(db, id(name))!;
beforeEach(() => { db = openDb(":memory:"); });

describe("roles", () => {
  it("an ended role gives no power", () => {
    expect(who("Arjun Verma").roles).toEqual([]);
    expect(p.isCoordinator(who("Arjun Verma"), club("robotics"))).toBe(false);
  });
  it("a suspended person loses every power at once", () => {
    run(db, "update users set suspended = 1 where name = 'Aditi Rao'");
    expect(p.isCouncil(who("Aditi Rao"))).toBe(false);
    expect(p.canUseChannel(who("Aditi Rao"), channel("general"))).toBe(false);
  });
  it("General Secretary, Joint Secretary and admin have different powers", () => {
    const gs = who("Aditi Rao"), js = who("Mohit Saxena"), admin = who("Platform Admin"), riya = id("Riya Sharma"), c = club("aero");
    expect(p.canGiveRole(gs, "coordinator", riya, { club_id: c, wing: "cultural" })).toBe(true);
    expect(p.canGiveRole(js, "coordinator", riya, { club_id: c, wing: "cultural" })).toBe(false);
    expect(p.canGiveRole(gs, "joint_secretary", riya, { wing: "cultural" })).toBe(true);
    expect(p.canGiveRole(gs, "general_secretary", riya, { wing: "sports" })).toBe(false);
    expect(p.canGiveRole(js, "joint_secretary", riya, { wing: "cultural" })).toBe(false);
    expect(p.canGiveRole(admin, "joint_secretary", riya, { wing: "cultural" })).toBe(true);
    expect(p.canDecideClub(gs, { proposed_by: riya, wing: "cultural" })).toBe(true);
    expect(p.canDecideClub(js, { proposed_by: riya, wing: "cultural" })).toBe(false);
    expect(p.canSeeAuditLog(js)).toBe(false);
  });
  it("nobody gives a role to themselves, and nobody can create another admin", () => {
    const admin = who("Platform Admin");
    expect(p.canGiveRole(admin, "general_secretary", admin.user.id, {})).toBe(false);
    expect(p.canGiveRole(admin, "admin", id("Riya Sharma"), {})).toBe(false);
  });
});

describe("council wings, club teams, classes and hostels", () => {
  const give = (name: string, role: string, extra: Record<string, string | number> = {}) => {
    const keys = ["user_id", "role", ...Object.keys(extra)];
    run(db, `insert into roles (${keys.join(", ")}) values (${keys.map(() => "?").join(", ")})`, id(name), role, ...Object.values(extra));
  };
  it("a General Secretary leads only their own wing, and needs nobody's approval there", () => {
    give("Karan Singh", "general_secretary", { wing: "sports" });
    const sports = who("Karan Singh");
    expect(p.headsWing(sports, "sports")).toBe(true);
    expect(p.headsWing(sports, "cultural")).toBe(false);
    expect(p.canDecideEvent(sports, { created_by: 5, wing: "cultural" })).toBe(false);
    expect(p.canDecideEvent(sports, { created_by: 5, wing: "sports" })).toBe(true);
    expect(p.canGiveRole(sports, "coordinator", 6, { club_id: club("aero"), wing: "cultural" })).toBe(false);
    expect(p.canRunMatches(sports)).toBe(true);
    expect(p.headsWing(who("Mohit Saxena"), "sports")).toBe(false);
  });
  it("a core team member can do only what the coordinator allowed, in that club", () => {
    give("Arjun Verma", "core", { club_id: club("shutter"), can: '["posts"]' });
    const a = who("Arjun Verma");
    expect(p.canPostUpdate(a, club("shutter"))).toBe(true);
    expect(p.canRunAuditions(a, club("shutter"))).toBe(false);
    expect(p.canManageMembers(a, club("shutter"))).toBe(false);
    expect(p.canPostUpdate(a, club("robotics"))).toBe(false);
    expect(p.canGiveRole(a, "core", 6, { club_id: club("shutter") })).toBe(false);
    expect(p.isMember(a, club("shutter"))).toBe(true);
  });
  it("a class representative writes only for their own class", () => {
    give("Riya Sharma", "class_rep", { branch: "CSE", year: 2 });
    expect(p.isClassRep(who("Riya Sharma"), "CSE", 2)).toBe(true);
    expect(p.isClassRep(who("Riya Sharma"), "CSE", 3)).toBe(false);
    expect(p.isClassRep(who("Dev Mishra"), "CSE", 3)).toBe(false);
  });
  it("a hostel's chat opens only for people its secretary confirmed, and closes when the stay ends", () => {
    run(db, "insert into hostels (id, slug, name) values (90, 'a', 'Hostel A'), (91, 'b', 'Hostel B')");
    const c: Channel = { id: 1, slug: "h", name: "", about: "", kind: "hostel", club_id: null, year: null, branch: null, hostel_id: 90 };
    run(db, "insert into hostel_members (user_id, hostel_id, status) values (?, 90, 'asked')", id("Riya Sharma"));
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(false);
    run(db, "update hostel_members set status = 'in'");
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(true);
    expect(p.canUseChannel(who("Riya Sharma"), { ...c, hostel_id: 91 })).toBe(false);
    expect(p.canUseChannel(who("Platform Admin"), c)).toBe(false);
    run(db, "update hostel_members set until = '2020-06-30'");
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(false);
    give("Neha Gupta", "mess_member", { hostel_id: 90 });
    expect(p.runsMess(who("Neha Gupta"), 90)).toBe(true);
    expect(p.runsMess(who("Neha Gupta"), 91)).toBe(false);
    expect(p.runsHostel(who("Neha Gupta"), 90)).toBe(false);
    expect(p.canGiveRole(who("Neha Gupta"), "mess_member", 6, { hostel_id: 90 })).toBe(false);
  });
  it("branch and class chats follow the confirmed branch and year", () => {
    const c: Channel = { id: 1, slug: "c", name: "", about: "", kind: "class", club_id: null, year: 2, branch: "CSE", hostel_id: null };
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(true);
    expect(p.canUseChannel(who("Dev Mishra"), c)).toBe(false);
    expect(p.canUseChannel(who("Dev Mishra"), { ...c, kind: "branch", year: null })).toBe(true);
    expect(p.canUseChannel(who("Sana Ali"), { ...c, kind: "branch", year: null })).toBe(false);
  });
});

describe("clubs", () => {
  it("a coordinator controls only their own club", () => {
    const dev = who("Dev Mishra");
    expect(p.canEditClub(dev, { id: club("robotics"), wing: "technical" })).toBe(true);
    expect(p.canEditClub(dev, { id: club("sargam"), wing: "cultural" })).toBe(false);
    expect(p.canRunAuditions(dev, club("sargam"))).toBe(false);
  });
  it("the council cannot read applicants' answers", () => {
    expect(p.canRunAuditions(who("Aditi Rao"), club("robotics"))).toBe(false);
  });
  it("a member cannot run auditions", () => {
    expect(p.canRunAuditions(who("Riya Sharma"), club("sargam"))).toBe(false);
  });
  it("only verified current students outside the club can apply, and only while it is open", () => {
    const a = one<Audition>(db, "select * from auditions where club_id = ?", club("sargam"))!;
    a.closes_on = "2999-01-01";
    expect(p.whyCannotApply(who("Arjun Verma"), a)).toBeNull();
    expect(p.whyCannotApply(who("Pooja Yadav"), a)).toMatch(/confirm/);
    expect(p.whyCannotApply(who("Karan Singh"), a)).toMatch(/current students/);
    expect(p.whyCannotApply(who("Riya Sharma"), a)).toMatch(/already in/);
    expect(p.whyCannotApply(null, a)).toMatch(/Sign in/);
    expect(p.whyCannotApply(who("Arjun Verma"), { ...a, closes_on: "2020-01-01" })).toMatch(/closed/);
  });
});

describe("chat", () => {
  it("members-only channels refuse outsiders, including the council", () => {
    const c = channel("sargam-members");
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(true);
    expect(p.canUseChannel(who("Arjun Verma"), c)).toBe(false);
    expect(p.canUseChannel(who("Aditi Rao"), c)).toBe(false);
  });
  it("year channels are for that year only", () => {
    expect(p.canUseChannel(who("Arjun Verma"), channel("year-1"))).toBe(true);
    expect(p.canUseChannel(who("Riya Sharma"), channel("year-1"))).toBe(false);
    expect(p.canUseChannel(who("Nikhil Bansal"), channel("year-1"))).toBe(false); // MBA first year
    expect(p.canUseChannel(who("Nikhil Bansal"), channel("class-mba-1"))).toBe(true);
    expect(p.canUseChannel(who("Karan Singh"), channel("year-1"))).toBe(false);
  });
  it("open channels need a confirmed account", () => {
    expect(p.canUseChannel(who("Karan Singh"), channel("general"))).toBe(true);
    expect(p.canUseChannel(who("Pooja Yadav"), channel("general"))).toBe(false);
    expect(p.canUseChannel(null, channel("general"))).toBe(false);
  });
  it("a private talk opens only after both agree, and only for those two", () => {
    const c: Channel = { id: 999, slug: "t", name: "", about: "", kind: "talk", club_id: null, year: null, branch: null, hostel_id: null };
    const t: Talk = { channel_id: 999, from_id: id("Riya Sharma"), to_id: id("Arjun Verma"), status: "pending", created_at: "" };
    expect(p.canUseChannel(who("Riya Sharma"), c, t)).toBe(false);
    t.status = "accepted";
    expect(p.canUseChannel(who("Riya Sharma"), c, t)).toBe(true);
    expect(p.canUseChannel(who("Platform Admin"), c, t)).toBe(false);
    expect(p.canUseChannel(who("Riya Sharma"), c)).toBe(false);
  });
});

describe("notices, events and papers", () => {
  it("a notice reaches only its audience", () => {
    const first = one<Notice>(db, "select * from notices where audience = 'year1'")!;
    const members = one<Notice>(db, "select * from notices where audience = 'members'")!;
    expect(p.canSeeNotice(who("Arjun Verma"), first)).toBe(true);
    expect(p.canSeeNotice(who("Riya Sharma"), first)).toBe(false);
    expect(p.canSeeNotice(null, first)).toBe(false);
    expect(p.canSeeNotice(who("Riya Sharma"), members)).toBe(true);
    expect(p.canSeeNotice(who("Dev Mishra"), members)).toBe(false);
  });
  it("nobody approves their own event or paper", () => {
    const js = who("Mohit Saxena");
    expect(p.canDecideEvent(js, { created_by: js.user.id, wing: null })).toBe(false);
    expect(p.canDecideEvent(js, { created_by: 4, wing: null })).toBe(true);
    expect(p.canReviewPaper(js, { uploaded_by: js.user.id })).toBe(false);
    expect(p.canReviewPaper(who("Dev Mishra"), { uploaded_by: 6 })).toBe(false);
  });
  it("an unchecked paper opens only for its uploader and the council", () => {
    const paper = one<Paper>(db, "select * from papers where status = 'pending'")!;
    expect(p.canOpenPaper(who("Riya Sharma"), paper)).toBe(true);
    expect(p.canOpenPaper(who("Mohit Saxena"), paper)).toBe(true);
    expect(p.canOpenPaper(who("Arjun Verma"), paper)).toBe(false);
    expect(p.canOpenPaper(null, paper)).toBe(false);
  });
});
