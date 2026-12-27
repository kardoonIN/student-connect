import { beforeEach, describe, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { sessionStart } from "./format";
import { visibleNotices } from "./home";
import { loadViewer, type Viewer } from "./permissions";
import { timeline, type Source } from "./timeline";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const robotics = () => one<{ id: number }>(db, "select id from clubs where slug = 'robotics'")!.id;
const notice = (title: string, audience: string, club: number | null = null, at = "2027-01-05 10:00:00") => run(db, "insert into notices (club_id, title, body, audience, created_by, created_at) values (?, ?, 'x', ?, ?, ?)", club, title, audience, id("Dev Mishra"), at);
const post = (body: string, at: string, hidden = 0) => run(db, "insert into posts (club_id, author_id, body, created_at, hidden) values (?, ?, ?, ?, ?)", robotics(), id("Dev Mishra"), body, at, hidden);
const words = (v: Viewer | null, from: Source, o = {}) => timeline(db, v, from, o).items.map(i => i.post?.body ?? i.notice!.title);
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from notices"); run(db, "delete from posts"); });

describe("everything a club wrote", () => {
  it("mixes updates and notices, newest first, and the pages neither repeat nor lose one", () => {
    const at = "2027-01-05 10:00:00"; // all in the same second, the hardest case
    for (let i = 0; i < 7; i++) { post(`post ${i}`, at); notice(`notice ${i}`, "everyone", robotics(), at); }
    post("newest", "2027-01-06 10:00:00");
    const seen: string[] = []; let before: string | undefined;
    do { const page = timeline(db, null, { club: robotics() }, { limit: 4, before }); seen.push(...page.items.map(i => i.post?.body ?? i.notice!.title)); before = page.next ?? undefined; } while (before);
    expect(seen).toHaveLength(15); expect(new Set(seen).size).toBe(15); expect(seen[0]).toBe("newest");
  });
  it("keeps members' notices and hidden updates from everyone else", () => {
    notice("For all", "everyone", robotics()); notice("Members only", "members", robotics()); post("Taken down", "2027-01-05 10:00:00", 1);
    run(db, "delete from roles where user_id = ?", id("Arjun Verma"));
    for (const v of [null, who("Arjun Verma"), who("Pooja Yadav"), who("Aditi Rao")]) expect(words(v, { club: robotics() }), v?.user.name).toEqual(["For all"]);
    expect(words(who("Dev Mishra"), { club: robotics() }).sort()).toEqual(["For all", "Members only"]);
  });
  it("starts from the newest when the address was changed by hand", () => {
    notice("One", "everyone", robotics());
    for (const before of ["x", "2027' or 1=1 --", "2027-01-05 10:00:00~user~1"]) expect(words(null, { club: robotics() }, { before })).toEqual(["One"]);
  });
});

describe("class and hostel notices", () => {
  it("show only a person's own class, and only from this session", () => {
    const start = sessionStart(), before = `${Number(start.slice(0, 4))}-06-20 10:00:00`, after = `${start} 10:00:00`;
    notice("Old batch", "class:CSE:2", null, before); notice("Our lab", "class:CSE:2", null, after); notice("Other class", "class:ECE:1", null, after);
    expect(words(who("Riya Sharma"), "class")).toEqual(["Our lab"]);
    expect(visibleNotices(db, who("Riya Sharma")).map(n => n.title)).toEqual(["Our lab"]); // the same on Home and Notices
    expect(words(null, "class")).toEqual([]); expect(words(who("Pooja Yadav"), "class")).toEqual([]); expect(words(who("Karan Singh"), "class")).toEqual([]);
  });
  it("show only the hostel where the secretary confirmed the person", () => {
    notice("Water off", "hostel:1"); notice("Other hostel", "hostel:2");
    const riya = who("Riya Sharma");
    expect(words({ ...riya, hostel: 1 }, "hostel")).toEqual(["Water off"]);
    expect(words({ ...riya, hostel: null }, "hostel")).toEqual([]); expect(words(null, "hostel")).toEqual([]);
  });
});

it("a session starts in July", () => {
  expect(["2027-06-30", "2027-07-01", "2027-01-10", "2026-12-25"].map(sessionStart)).toEqual(["2026-07-01", "2027-07-01", "2026-07-01", "2026-07-01"]);
});
