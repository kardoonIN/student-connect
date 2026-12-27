import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { visibleNotices } from "./home";
import { noticeDesks, postNotice, takeDownNotice } from "./notices";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const notice = (over = {}) => ({ club: "", title: "Hostel water supply", body: "No water from 2 pm to 4 pm.", audience: "everyone", ...over });
const alerted = (text: string) => all<{ name: string }>(db, "select u.name from notifications n join users u on u.id = n.user_id where n.text like ? order by u.name", text).map(r => r.name);
beforeEach(() => { db = openDb(":memory:"); });

describe("notices", () => {
  const titles = (name: string) => visibleNotices(db, who(name)).map(n => n.title);
  it("students cannot post, and a club cannot post as the council or as urgent", () => {
    expect(() => postNotice(db, who("Riya Sharma"), notice())).toThrow();
    expect(() => postNotice(db, who("Dev Mishra"), notice())).toThrow();
    expect(() => postNotice(db, who("Dev Mishra"), notice({ club: "robotics", urgent: "on" }))).toThrow(/urgent/);
    expect(() => postNotice(db, who("Dev Mishra"), notice({ club: "robotics", audience: "year1" }))).toThrow(/cannot send/);
    expect(() => postNotice(db, who("Mohit Saxena"), notice({ audience: "members" }))).toThrow();
  });
  it("a year notice alerts and reaches only that year", () => {
    postNotice(db, who("Mohit Saxena"), notice({ audience: "year2", urgent: "on" }));
    expect(all<{ user_id: number }>(db, "select user_id from notifications where text like 'Urgent%'").length).toBe(one<{ n: number }>(db, "select count(*) n from users where kind = 'student' and year = 2 and verified = 1")!.n);
    expect(titles("Riya Sharma")).toContain("Hostel water supply");
    expect(titles("Arjun Verma")).not.toContain("Hostel water supply");
  });
  it("an open club notice shows on the home page of followers only", () => {
    postNotice(db, who("Dev Mishra"), notice({ club: "robotics", title: "Lab opens at 5" }));
    expect(titles("Arjun Verma")).toContain("Lab opens at 5");
    expect(titles("Riya Sharma")).not.toContain("Lab opens at 5");
    expect(visibleNotices(db, null).map(n => n.title)).not.toContain("Lab opens at 5");
  });
  it("only the writer or the General Secretary can take one down", () => {
    const id = one<{ id: number }>(db, "select id from notices where club_id is not null")!.id;
    expect(() => takeDownNotice(db, who("Dev Mishra"), id)).toThrow();
    expect(() => takeDownNotice(db, who("Mohit Saxena"), id)).toThrow();
    // Only the General Secretary of the club's own wing.
    const wing = one<{ wing: string }>(db, "select c.wing from notices n join clubs c on c.id = n.club_id where n.id = ?", id)!.wing;
    const [mine, other] = wing === "technical" ? ["Tara Srivastava", "Aditi Rao"] : ["Aditi Rao", "Tara Srivastava"];
    expect(() => takeDownNotice(db, who(other), id)).toThrow(/cannot take down/);
    takeDownNotice(db, who(mine), id);
  });
  it("a class representative reaches their own class and nobody else", () => {
    postNotice(db, who("Harsh Pandey"), notice({ title: "CT1 on Monday", audience: "class:CSE:2" }));
    expect(alerted("CT1 on Monday")).toEqual(["Riya Sharma"]);
    expect(titles("Riya Sharma")).toContain("CT1 on Monday");
    expect(titles("Kavya Nair")).not.toContain("CT1 on Monday");
    expect(titles("Aditi Rao")).not.toContain("CT1 on Monday");
    for (const audience of ["branch:IT", "class:MBA:3", "class:CSE:2:x", "branch:CSE:1"]) expect(() => postNotice(db, who("Aditi Rao"), notice({ audience }))).toThrow(/Choose who/);
    postNotice(db, who("Aditi Rao"), notice({ audience: "branch:MTech Microelectronics" }));
    for (const audience of ["class:CSE:3", "class:ECE:2", "branch:CSE", "everyone", "year2"]) expect(() => postNotice(db, who("Harsh Pandey"), notice({ audience }))).toThrow(/cannot send/);
    expect(() => postNotice(db, who("Riya Sharma"), notice({ audience: "class:CSE:2" }))).toThrow(/cannot send/);
  });
  it("a hostel team reaches only confirmed people of its hostel", () => {
    const hostel = Number(run(db, "insert into hostels (slug, name) values ('test-a', 'Test A')").lastInsertRowid), other = Number(run(db, "insert into hostels (slug, name) values ('test-b', 'Test B')").lastInsertRowid);
    run(db, "delete from hostel_members where user_id in (?, ?)", id("Arjun Verma"), id("Kavya Nair"));
    run(db, "insert into hostel_members (user_id, hostel_id, status) values (?, ?, 'in'), (?, ?, 'asked')", id("Arjun Verma"), hostel, id("Kavya Nair"), hostel);
    run(db, "insert into roles (user_id, role, hostel_id) values (?, 'mess_member', ?)", id("Riya Sharma"), hostel);
    postNotice(db, who("Riya Sharma"), notice({ title: "Dinner is late today", audience: `hostel:${hostel}` }));
    expect(alerted("Dinner is late today")).toEqual(["Arjun Verma"]);
    expect(titles("Arjun Verma")).toContain("Dinner is late today");
    expect(titles("Kavya Nair")).not.toContain("Dinner is late today");
    expect(titles("Aditi Rao")).not.toContain("Dinner is late today");
    expect(() => postNotice(db, who("Riya Sharma"), notice({ audience: `hostel:${other}` }))).toThrow(/cannot send/);
  });
  it("a person can only write as the posts they hold", () => {
    expect(noticeDesks(db, who("Arjun Verma"))).toEqual([]);
    expect(noticeDesks(db, who("Harsh Pandey")).map(d => d.key)).toEqual(["class:CSE:2"]);
    expect(noticeDesks(db, who("Kavya Nair")).map(d => d.key)).toEqual(["robotics"]);
  });
});
