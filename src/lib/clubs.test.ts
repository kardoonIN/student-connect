import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { LOGOS } from "../college/college";
import * as c from "./clubs";
import { all, one, openDb, run, type Channel, type Club, type DB } from "./db";
import { canUseChannel, isClubTeam, isCoordinator, isMember, loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const club = (slug: string) => c.clubBySlug(db, slug)!;
const count = (sql: string, ...p: (string | number)[]) => one<{ n: number }>(db, `select count(*) n from ${sql}`, ...p)!.n;
const alerts = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? order by id desc", id(name)).map(n => n.text);

const page = (o = {}) => ({ club: club("sargam").id, tagline: "Music for everyone", about: "", how_to_join: "", instagram: "", website: "", palette: "gulal", texture: "strings", ...o });
const proposal = (o = {}) => ({ name: "Quiz Club", kind: "Club", tagline: "", about: "", instagram: "", palette: "neel", texture: "dots", proposal_note: "Faculty in charge: [Name to confirm]", ...o });
const pending = (o = {}) => club(c.proposeClub(db, who("Riya Sharma"), proposal(o)));

beforeEach(() => {
  db = openDb(":memory:");
});

describe("running a club", () => {
  it("only its coordinator or the General Secretary edits the page", () => {
    for (const name of ["Dev Mishra", "Riya Sharma", "Mohit Saxena"]) expect(() => c.updateClub(db, who(name), page())).toThrow(/permission/);
    c.updateClub(db, who("Aditi Rao"), page({ instagram: "https://www.instagram.com/sample", website: "https://sample.test/club" }));
    expect(club("sargam")).toMatchObject({ tagline: "Music for everyone", instagram: "https://www.instagram.com/sample" });
  });
  it("drops the outside source once a coordinator saves the page, not when someone else edits it", () => {
    run(db, "update clubs set source = 'college.example' where slug = 'sargam'");
    c.updateClub(db, who("Aditi Rao"), page());
    expect(club("sargam").source).toBe("college.example");
    c.updateClub(db, who("Neha Gupta"), page());
    expect(club("sargam").source).toBe("");
  });
  it("gives members' names only to people in that club, and the number to everyone", () => {
    const people = (name: string | null) => c.clubPeople(db, name ? who(name) : null, club("sargam").id);
    for (const name of [null, "Arjun Verma", "Dev Mishra", "Aditi Rao", "Pooja Yadav"]) {
      expect(people(name)).toMatchObject({ count: 1, members: [] });
      expect(people(name).coordinators.map(m => m.name)).toEqual(["Neha Gupta"]);
    }
    for (const name of ["Neha Gupta", "Riya Sharma"]) expect(people(name).members.map(m => m.name)).toEqual(["Riya Sharma"]);
    // Someone who became coordinator is not also counted as a member.
    run(db, "insert into roles (user_id, role, club_id) values (?, 'coordinator', ?)", id("Riya Sharma"), club("sargam").id);
    expect(people(null)).toMatchObject({ count: 0 });
  });
  it("refuses unsafe links and colours that are not in the list", () => {
    const save = (o: object) => () => c.updateClub(db, who("Neha Gupta"), page(o));
    for (const instagram of ["javascript:alert(1)", "http://instagram.com/a", "https://instagram.com.evil.test/a", "https://instagram.com@evil.test/", "https://evil.test/instagram.com/"])
      expect(save({ instagram })).toThrow(/Instagram link/);
    for (const website of ["javascript:alert(1)", "http://sample.test", "data:text/html,hi"]) expect(save({ website })).toThrow(/https/);
    for (const bad of ["red", "constructor", "__proto__", ""]) {
      expect(save({ palette: bad })).toThrow(/colour/);
      expect(save({ texture: bad })).toThrow(/texture/);
    }
  });
  it("a club can wear its own official logo, and never another club's", () => {
    const neha = who("Neha Gupta");
    Object.assign(LOGOS, { sargam: "Sargam", rangmanch: "Rangmanch" }); onTestFinished(() => { delete LOGOS.sargam; delete LOGOS.rangmanch; });
    c.updateClub(db, neha, page({ texture: "logo-sargam" })); expect(club("sargam").texture).toBe("logo-sargam");
    expect(() => c.updateClub(db, neha, page({ texture: "logo-rangmanch" }))).toThrow(/own logo/);
    expect(() => c.proposeClub(db, who("Aditi Rao"), proposal({ texture: "logo-rangmanch" }))).toThrow(/texture/);
  });
  it("only its coordinator changes titles or ends a membership, and never a coordinator's", () => {
    const [neha, riya] = c.members(db, club("sargam").id);
    for (const name of ["Dev Mishra", "Riya Sharma", "Aditi Rao"]) {
      expect(() => c.setTitle(db, who(name), { id: riya.id, title: "Lead singer" })).toThrow(/permission/);
      expect(() => c.endMembership(db, who(name), riya.id)).toThrow(/permission/);
    }
    c.setTitle(db, who("Neha Gupta"), { id: riya.id, title: "Lead singer" });
    expect(c.members(db, club("sargam").id)[1].title).toBe("Lead singer");
    expect(() => c.endMembership(db, who("Neha Gupta"), neha.id)).toThrow(/General Secretary/);
    c.endMembership(db, who("Neha Gupta"), riya.id);
    expect(isMember(who("Riya Sharma"), club("sargam").id)).toBe(false);
    expect(count("roles where id = ? and ends_at is not null", riya.id)).toBe(1);
    // A council role is not a club role, so its id is refused too.
    expect(() => c.endMembership(db, who("Neha Gupta"), one<{ id: number }>(db, "select id from roles where role = 'admin'")!.id)).toThrow(/permission/);
  });
  it("following is on or off, never double", () => {
    const follow = (n: string) => c.setFollow(db, who("Arjun Verma"), { club: club("aero").id, follow: n });
    follow("1"); follow("1");
    expect(c.isFollowing(db, id("Arjun Verma"), club("aero").id)).toBe(true);
    follow("0");
    expect(c.isFollowing(db, id("Arjun Verma"), club("aero").id)).toBe(false);
  });
});

describe("registering a club", () => {
  it("waits for the General Secretary and is hidden from everyone else", () => {
    const q = pending();
    expect(q).toMatchObject({ slug: "quiz-club", status: "pending" });
    expect(alerts("Aditi Rao")[0]).toBe("Riya Sharma wants to register Quiz Club.");
    expect(["Riya Sharma", "Aditi Rao", "Platform Admin", "Mohit Saxena", "Arjun Verma"].map(n => c.canSeeClub(who(n), q))).toEqual([true, true, true, false, false]);
    expect(c.canSeeClub(null, q)).toBe(false);
  });
  it("refuses unconfirmed people, a name already used, and a third waiting club", () => {
    expect(() => c.proposeClub(db, who("Pooja Yadav"), proposal())).toThrow(/confirm/);
    expect(() => pending({ name: " sports   CLUB " })).toThrow(/already on/);
    pending(); pending({ name: "Astronomy" });
    expect(() => pending({ name: "Film Club" })).toThrow(/2 clubs waiting/);
  });
  it("never takes a web address the app needs", () => {
    const slug = (name: string) => { const s = pending({ name }).slug; run(db, "delete from clubs where slug = ?", s); return s; };
    expect(["New", "Alumni", "Year 1", "Talk", "Talk 7", "Sargam Members", "Ask Seniors", "कला", "Robotics!"].map(slug))
      .toEqual(["new-club", "alumni-club", "year-1-club", "talk-club", "talk-7-club", "sargam-members-club", "ask-seniors-club", "club", "robotics-2"]);
  });
  it("only the General Secretary or admin decides, never on their own club", () => {
    const q = pending();
    for (const name of ["Mohit Saxena", "Riya Sharma", "Dev Mishra"]) expect(() => c.decideClub(db, who(name), q.id, true, "")).toThrow(/permission/);
    const own = club(c.proposeClub(db, who("Aditi Rao"), proposal({ name: "Astronomy" })));
    expect(() => c.decideClub(db, who("Aditi Rao"), own.id, true, "")).toThrow(/permission/);
    expect(club("quiz-club").status).toBe("pending");
  });
  it("a yes makes it live with a coordinator and two chat channels, once", () => {
    const q = pending();
    c.decideClub(db, who("Aditi Rao"), q.id, true, "Welcome.");
    expect(club("quiz-club").status).toBe("active");
    expect(isCoordinator(who("Riya Sharma"), q.id)).toBe(true);
    const channels = all<Channel>(db, "select * from channels where club_id = ? order by id", q.id);
    expect(channels.map(x => [x.slug, x.kind])).toEqual([["quiz-club", "club_open"], ["quiz-club-members", "club_members"]]);
    expect(canUseChannel(who("Arjun Verma"), channels[1])).toBe(false);
    expect(alerts("Riya Sharma")[0]).toBe("Quiz Club is live. You are its coordinator. Welcome.");
    expect(() => c.decideClub(db, who("Aditi Rao"), q.id, false, "")).toThrow(/already been decided/);
  });
  it("a no gives no power, and the name can be sent again", () => {
    const q = pending();
    c.decideClub(db, who("Aditi Rao"), q.id, false, "Please add the faculty in charge.");
    expect((club("quiz-club") as Club).status).toBe("rejected");
    expect(isCoordinator(who("Riya Sharma"), q.id)).toBe(false);
    expect(alerts("Riya Sharma")[0]).toMatch(/not listed. Please add/);
    expect(pending().slug).toBe("quiz-club-2");
  });
});

describe("the club's team", () => {
  const role = (name: string, slug = "sargam") => one<{ id: number; role: string; can: string; title: string }>(db, "select * from roles where user_id = ? and club_id = ? and ends_at is null", id(name), club(slug).id)!;
  it("only a coordinator gives powers, never to themselves, and taking all away makes a member again", () => {
    const riya = role("Riya Sharma").id;
    for (const name of ["Aditi Rao", "Dev Mishra", "Riya Sharma"]) expect(() => c.setPowers(db, who(name), riya, ["auditions"])).toThrow(/permission|Only a coordinator/);
    expect(() => c.setPowers(db, who("Neha Gupta"), role("Neha Gupta").id, ["page"])).toThrow(/not to themselves/);
    c.setPowers(db, who("Neha Gupta"), riya, ["auditions", "made-up"]);
    expect(role("Riya Sharma")).toMatchObject({ role: "core", can: '["auditions"]', title: "Core team" });
    expect(isClubTeam(who("Riya Sharma"), club("sargam").id)).toBe(true);
    // A core team member can't raise themselves or others.
    expect(() => c.setPowers(db, who("Riya Sharma"), riya, ["members", "page"])).toThrow();
    c.setPowers(db, who("Neha Gupta"), riya, []);
    expect(role("Riya Sharma")).toMatchObject({ role: "member", can: "[]", title: "Member" });
  });
  it("adds only people who can be found, once, and tells them", () => {
    const neha = who("Neha Gupta"), sw = club("sargam").id, find = (q: string) => c.peopleToAdd(db, neha, sw, q).map(p => p.name);
    expect(() => c.peopleToAdd(db, who("Riya Sharma"), sw, "Harsh")).toThrow(/permission/);
    expect(find("Harsh")).toEqual(["Harsh Pandey"]);
    expect(find("H")).toEqual([]);
    run(db, "update users set listed = 0 where id = ?", id("Harsh Pandey"));
    run(db, "delete from follows where user_id = ?", id("Harsh Pandey"));
    expect(find("Harsh")).toEqual([]);
    expect(() => c.addMember(db, neha, sw, id("Harsh Pandey"))).toThrow(/can't be added/);
    c.addMember(db, neha, sw, id("Farhan Khan"));
    expect(alerts("Farhan Khan")[0]).toMatch(/added you to Sargam/);
    expect(() => c.addMember(db, neha, sw, id("Farhan Khan"))).toThrow(/can't be added/);
    expect(() => c.addMember(db, who("Dev Mishra"), sw, id("Kavya Nair"))).toThrow(/permission/);
  });
  it("lets a member leave, and a coordinator only after a handover", () => {
    c.leaveClub(db, who("Riya Sharma"), club("sargam").id);
    expect(isMember(who("Riya Sharma"), club("sargam").id)).toBe(false);
    expect(() => c.leaveClub(db, who("Neha Gupta"), club("sargam").id)).toThrow(/next coordinator/);
    expect(() => c.leaveClub(db, who("Kavya Nair"), club("sargam").id)).toThrow(/not in this club/);
  });
  it("shows a person their own few clubs, and never a draft audition as open", () => {
    const riya = c.clubsForMe(db, who("Riya Sharma"));
    expect(riya.mine.map(x => x.slug)).toContain("sargam");
    expect(riya.picked.length).toBeLessThanOrEqual(4);
    expect(riya.all.length).toBeGreaterThan(riya.picked.length);
    expect(riya.all.some(x => x.slug === "placement-cell")).toBe(false);
    run(db, "update auditions set draft = 1");
    expect(c.clubsForMe(db, who("Arjun Verma")).open).toEqual([]);
  });
});
