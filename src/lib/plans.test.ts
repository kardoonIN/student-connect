import { beforeEach, describe, expect, it } from "vitest";
import { channelFor, channelList } from "./chat";
import { all, one, openDb, run, type DB } from "./db";
import { addFlag, decideFlag, openFlags } from "./flags";
import { addDays, todayIST } from "./format";
import { togetherLines } from "./hubs";
import { blockPerson, eraseAccount, findPerson } from "./people";
import { loadViewer } from "./permissions";
import * as p from "./plans";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const form = (o: Record<string, string | number>) => { const f = new FormData(); for (const k in o) f.set(k, String(o[k])); return f; };
const alerts = (name: string) => all<{ text: string; link: string }>(db, "select text, link from notifications where user_id = ? order by id", id(name));
const day = (n: number) => addDays(todayIST(), n);
const JOURNEY = { type: "home", city: "Kanpur", on_date: "", at_time: "17:30", transport: "train", number: "Test Express", places: "2", about: "One bag", meet: "Gate 2 at 4 pm", audience: "everyone", join_by: "open" };
const OUTING = { type: "movie", title: "Movie on Saturday", to_place: "Some cinema", on_date: "", at_time: "18:00", cost: "200", places: "", about: "", meet: "Main gate", audience: "everyone", join_by: "ask" };
const go = (name: string, o = {}) => p.createPlan(db, who(name), "journey", { ...JOURNEY, on_date: day(5), ...o });
const out = (name: string, o = {}) => p.createPlan(db, who(name), "outing", { ...OUTING, on_date: day(3), ...o });
const join = (name: string, plan: number, note = "") => p.joinPlan(db, who(name), form({ id: plan, note }));
const leave = (name: string, plan: number) => p.leavePlan(db, who(name), form({ id: plan }));
const answer = (by: string, plan: number, name: string, a: "accept" | "decline") => p.answerPlanAsk(db, who(by), form({ id: plan, person: id(name), answer: a }));
const see = (name: string, plan: number) => p.getPlan(db, who(name), plan);
const slug = (plan: number) => one<{ slug: string }>(db, "select c.slug from plans p join channels c on c.id = p.channel_id where p.id = ?", plan)!.slug;
const connect = (a: string, b: string) => {
  const { lastInsertRowid } = run(db, "insert into channels (slug, name, kind) values (?, 'x', 'talk')", `talk-${a}-${b}`);
  run(db, "insert into talks (channel_id, from_id, to_id, status) values (?, ?, ?, 'accepted')", lastInsertRowid, id(a), id(b));
};
const block = (a: string, b: string) => blockPerson(db, who(a), form({ id: id(b) }));
const women = (...names: string[]) => { for (const n of names) run(db, "update users set women = 'yes' where id = ?", id(n)); };

beforeEach(() => { db = openDb(":memory:"); run(db, "delete from plans"); run(db, "delete from listings"); });

describe("sharing a plan", () => {
  it("makes the title and both ends of a journey from the city", () => {
    expect(see("Riya Sharma", go("Riya Sharma", { city: "  new   Delhi " }))).toMatchObject({ title: "Nagpur to New Delhi", from_place: "Nagpur", to_place: "New Delhi", city: "New Delhi", mine: "starter", count: 1, left: 2 });
    expect(see("Riya Sharma", go("Riya Sharma", { type: "back" }))).toMatchObject({ title: "Kanpur to Nagpur", city: "Kanpur" });
  });
  it("is only for confirmed people, and only they see any", () => {
    const plan = go("Riya Sharma");
    expect(() => go("Pooja Yadav")).toThrow(/confirm your account/);
    for (const v of [null, who("Pooja Yadav")]) {
      expect(p.getPlan(db, v, plan)).toBeNull(); expect(p.journeys(db, v)).toEqual([]); expect(p.goingAround(db, v, { city: "Kanpur", type: "home", date: day(5) })).toBe(0);
    }
    expect(() => join("Pooja Yadav", plan)).toThrow(/no longer here/);
  });
  it("allows five open plans at a time", () => {
    const [first] = [1, 2, 3, 4, 5].map(n => go("Dev Mishra", { on_date: day(n) }));
    expect(() => out("Dev Mishra")).toThrow(/5 open plans/);
    p.setPlanOpen(db, who("Dev Mishra"), form({ id: first, open: 0 })); out("Dev Mishra");
    expect(() => p.setPlanOpen(db, who("Dev Mishra"), form({ id: first, open: 1 }))).toThrow(/5 open plans/);
  });
  it.each([[{ city: "" }, /city/], [{ city: "nagpur" }, /other city/], [{ on_date: "" }, /date/], [{ on_date: "2020-01-01" }, /past/], [{ on_date: "2099-01-01" }, /120 days/], [{ at_time: "late" }, /time/],
    [{ transport: "rocket" }, /travel/], [{ places: "0" }, /1 to 40/], [{ audience: "me" }, /who can see/], [{ type: "away" }, /going home/]])("refuses %j", (o, why) => { expect(() => go("Dev Mishra", o)).toThrow(why); });
});

describe("who sees a plan", () => {
  it("connections and close circle stay with those people, in every list and count", () => {
    connect("Riya Sharma", "Dev Mishra"); run(db, "insert into circle (owner_id, member_id) values (?, ?)", id("Riya Sharma"), id("Neha Gupta"));
    const near = go("Riya Sharma", { audience: "connections" }), close = out("Riya Sharma", { audience: "circle" });
    expect([see("Dev Mishra", near)?.id, see("Dev Mishra", close), see("Neha Gupta", near), see("Neha Gupta", close)?.id]).toEqual([near, null, null, close]);
    for (const name of ["Arjun Verma", "Aditi Rao", "Platform Admin"]) {
      expect(see(name, near), name).toBeNull(); expect(p.journeys(db, who(name)), name).toEqual([]); expect(p.outings(db, who(name)), name).toEqual([]);
      expect(p.goingAround(db, who(name), { city: "Kanpur", type: "home", date: day(5) }), name).toBe(0);
      expect(JSON.stringify(togetherLines(db, who(name))), name).not.toMatch(/1 journey|Movie on/);
      expect(() => join(name, near), name).toThrow(/no longer here/);
    }
  });
  it("women-only plans exist only for women the council confirmed", () => {
    expect(() => go("Riya Sharma", { women_only: "on" })).toThrow(/women confirmed/);
    women("Riya Sharma", "Kavya Nair", "Meera Joshi"); run(db, "update users set women = 'asked' where name = 'Neha Gupta'");
    const trip = go("Riya Sharma", { women_only: "on" }), film = out("Riya Sharma", { women_only: "on", join_by: "open" });
    expect(see("Kavya Nair", trip)).toMatchObject({ women_only: 1 });
    for (const name of ["Neha Gupta", "Dev Mishra", "Aditi Rao", "Platform Admin"]) {
      const v = who(name);
      expect([p.getPlan(db, v, trip), p.getPlan(db, v, film)], name).toEqual([null, null]);
      expect([...p.journeys(db, v), ...p.outings(db, v)], name).toEqual([]);
      expect(p.goingAround(db, v, { city: "Kanpur", type: "home", date: day(5) }), name).toBe(0);
      expect(JSON.stringify(togetherLines(db, v)), name).not.toMatch(/1 journey|Movie on/);
      expect(() => join(name, trip), name).toThrow(/no longer here/);
      expect(() => addFlag(db, v, { kind: "plan", id: trip, reason: "Spam or scam" }), name).toThrow(/no longer exists/);
    }
  });
  it("a woman whose confirmation is taken back loses the plan and its chat", () => {
    women("Riya Sharma", "Kavya Nair"); const trip = go("Riya Sharma", { women_only: "on" }); join("Kavya Nair", trip);
    expect(channelFor(db, who("Kavya Nair"), slug(trip))).toBeTruthy();
    run(db, "update users set women = '' where name = 'Kavya Nair'");
    expect(see("Kavya Nair", trip)).toBeNull(); expect(channelFor(db, who("Kavya Nair"), slug(trip))).toBeNull();
    expect(see("Riya Sharma", trip)).toMatchObject({ count: 1, people: [] });
  });
  it("the council reads that a women-only plan was reported, not where it goes", () => {
    women("Riya Sharma", "Kavya Nair"); const trip = go("Riya Sharma", { women_only: "on" });
    addFlag(db, who("Kavya Nair"), { kind: "plan", id: trip, reason: "Spam or scam" });
    expect(JSON.stringify(openFlags(db, who("Mohit Saxena")))).not.toMatch(/Kanpur/);
    decideFlag(db, who("Mohit Saxena"), "plan", trip, true);
    expect(see("Kavya Nair", trip)).toBeNull();
    expect(JSON.stringify(all(db, "select * from audit_log"))).not.toMatch(/Kanpur/);
  });
  it.each([["Riya Sharma", "Dev Mishra"], ["Dev Mishra", "Riya Sharma"]])("disappears when %s blocks %s, even for someone who is in, with its chat and alerts", (by, other) => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); block(by, other);
    expect(see("Dev Mishra", plan)).toBeNull(); expect(p.journeys(db, who("Dev Mishra"))).toEqual([]);
    expect(channelFor(db, who("Dev Mishra"), slug(plan))).toBeNull();
    expect(channelList(db, who("Dev Mishra")).some(c => c.slug === slug(plan))).toBe(false);
    expect(see("Riya Sharma", plan)).toMatchObject({ people: [], count: 1, left: 2 });
    const before = alerts("Dev Mishra").length; p.cancelPlan(db, who("Riya Sharma"), form({ id: plan }));
    expect(alerts("Dev Mishra")).toHaveLength(before);
  });
  it("two members who blocked each other don't see each other, and only the one who blocked is warned", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); join("Arjun Verma", plan); block("Dev Mishra", "Arjun Verma");
    expect(see("Dev Mishra", plan)).toMatchObject({ people: [{ name: "Dev Mishra" }], avoid: 1 });
    expect(see("Arjun Verma", plan)).toMatchObject({ people: [{ name: "Arjun Verma" }], avoid: 0 });
  });
  it("nobody can join a plan where someone has blocked them", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); block("Dev Mishra", "Arjun Verma");
    expect(() => join("Arjun Verma", plan)).toThrow("You can't join this plan.");
  });
  it("a suspended person's plans leave the lists, and take nobody", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(p.journeys(db, who("Arjun Verma"))).toEqual([]); expect(see("Arjun Verma", plan)).toBeNull();
    expect(see("Dev Mishra", plan)).toMatchObject({ status: "closed", starter: null });
  });
  it("past plans leave the lists, and only people who were in can still open them", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); run(db, "update plans set on_date = ?", day(-1));
    expect(p.journeys(db, who("Dev Mishra"))).toEqual([]); expect(p.myPlans(db, who("Dev Mishra"), "journey")).toEqual([]);
    expect(see("Arjun Verma", plan)).toBeNull(); expect(see("Dev Mishra", plan)?.id).toBe(plan);
  });
});

describe("what outsiders do not get", () => {
  it("the meeting point and the exact time of a journey, and names of people they do not know", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan);
    expect(see("Arjun Verma", plan)).toMatchObject({ meet: "", at_time: "", part: "Evening", people: [], count: 2, starter: { name: "Riya Sharma" } });
    expect(JSON.stringify([see("Arjun Verma", plan), p.journeys(db, who("Aditi Rao"))])).not.toMatch(/Gate 2|17:30|Dev Mishra/);
    expect(see("Dev Mishra", plan)).toMatchObject({ meet: "Gate 2 at 4 pm", at_time: "17:30", people: [{ name: "Dev Mishra" }] });
    connect("Dev Mishra", "Arjun Verma");
    expect(see("Arjun Verma", plan)!.people).toMatchObject([{ name: "Dev Mishra" }]);
  });
  it("someone who only asked is still an outsider", () => {
    const plan = go("Riya Sharma", { join_by: "ask" }); join("Dev Mishra", plan);
    expect(see("Dev Mishra", plan)).toMatchObject({ mine: "asked", meet: "", at_time: "" });
    expect(p.planChat(db, see("Dev Mishra", plan)!)).toBeNull(); expect(channelFor(db, who("Dev Mishra"), slug(plan))).toBeNull();
  });
  it("the chat: only people who are in, not even the council", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan);
    expect(p.planChat(db, see("Dev Mishra", plan)!)).toBe(slug(plan)); expect(channelFor(db, who("Dev Mishra"), slug(plan))).toBeTruthy();
    for (const name of ["Aditi Rao", "Platform Admin", "Arjun Verma"]) expect(channelFor(db, who(name), slug(plan)), name).toBeNull();
    leave("Dev Mishra", plan); expect(channelFor(db, who("Dev Mishra"), slug(plan))).toBeNull();
  });
  it("the text for a parent names only the person who shares it", () => {
    const plan = go("Riya Sharma", { meet: "Call Karan at gate 2", about: "With Karan" }); join("Dev Mishra", plan);
    const text = p.parentText(who("Dev Mishra"), see("Dev Mishra", plan)!);
    expect(text).toMatch(/^Dev Mishra's trip: Nagpur to Kanpur on .+, around 5:30 pm, by train \(Test Express\)/); expect(text).not.toMatch(/Riya|Karan/);
    const film = out("Riya Sharma", { title: "Movie with Karan" }); expect(p.parentText(who("Riya Sharma"), see("Riya Sharma", film)!)).not.toMatch(/Karan/);
  });
});

describe("joining", () => {
  it("open plans take people at once until they are full, and again when someone leaves", () => {
    const plan = go("Riya Sharma"); expect(join("Dev Mishra", plan)).toMatch(/You are in/); join("Arjun Verma", plan);
    expect(see("Neha Gupta", plan)).toMatchObject({ left: 0, count: 3 }); expect(() => join("Neha Gupta", plan)).toThrow(/full/);
    leave("Dev Mishra", plan); join("Neha Gupta", plan);
    expect(alerts("Riya Sharma").map(a => a.text)).toEqual(["Dev Mishra joined “Nagpur to Kanpur”.", "Arjun Verma joined “Nagpur to Kanpur”.", "Dev Mishra left “Nagpur to Kanpur”.", "Neha Gupta joined “Nagpur to Kanpur”."]);
  });
  it("one unread alert is enough", () => {
    const plan = go("Riya Sharma"); for (let i = 0; i < 4; i++) { join("Dev Mishra", plan); leave("Dev Mishra", plan); }
    expect(alerts("Riya Sharma")).toHaveLength(2);
  });
  it("asking first: notes reach only the person who shared the plan", () => {
    const plan = out("Riya Sharma"); join("Dev Mishra", plan, "secret note");
    expect(p.planAsks(db, who("Riya Sharma"), plan)).toMatchObject([{ name: "Dev Mishra", note: "secret note" }]); expect(see("Riya Sharma", plan)!.waiting).toBe(1);
    for (const name of ["Dev Mishra", "Arjun Verma", "Aditi Rao", "Platform Admin"]) { expect(p.planAsks(db, who(name), plan), name).toEqual([]); expect(see(name, plan)!.waiting, name).toBe(0); expect(JSON.stringify(see(name, plan)), name).not.toMatch(/secret/); }
    expect(() => join("Dev Mishra", plan)).toThrow(/already asked/); answer("Riya Sharma", plan, "Dev Mishra", "accept");
    expect(see("Dev Mishra", plan)!.mine).toBe("in"); expect(alerts("Dev Mishra").at(-1)).toEqual({ text: "You are in “Movie on Saturday”.", link: `/outings/${plan}` });
  });
  it("is closed for someone who was declined or removed", () => {
    const plan = out("Riya Sharma"); join("Dev Mishra", plan); answer("Riya Sharma", plan, "Dev Mishra", "decline"); expect(() => join("Dev Mishra", plan)).toThrow(/again/);
    join("Arjun Verma", plan); answer("Riya Sharma", plan, "Arjun Verma", "accept"); p.removeFromPlan(db, who("Riya Sharma"), form({ id: plan, person: id("Arjun Verma") }));
    expect(() => join("Arjun Verma", plan)).toThrow(/again/); expect(channelFor(db, who("Arjun Verma"), slug(plan))).toBeNull();
  });
  it("nobody is accepted into a full plan", () => {
    const plan = out("Riya Sharma", { places: "1" }); join("Dev Mishra", plan); join("Arjun Verma", plan); answer("Riya Sharma", plan, "Dev Mishra", "accept");
    expect(() => answer("Riya Sharma", plan, "Arjun Verma", "accept")).toThrow(/full/);
  });
});

describe("running a plan", () => {
  it("only the person who shared it answers, edits, removes, closes and cancels", () => {
    const plan = out("Riya Sharma"); join("Dev Mishra", plan); answer("Riya Sharma", plan, "Dev Mishra", "accept"); join("Arjun Verma", plan);
    for (const name of ["Dev Mishra", "Arjun Verma", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) for (const tryIt of [
      () => answer(name, plan, "Arjun Verma", "accept"), () => p.updatePlan(db, who(name), { ...OUTING, id: plan, on_date: day(3) }), () => p.removeFromPlan(db, who(name), form({ id: plan, person: id("Dev Mishra") })),
      () => p.setPlanOpen(db, who(name), form({ id: plan, open: 0 })), () => p.cancelPlan(db, who(name), form({ id: plan }))]) expect(tryIt, name).toThrow(/shared this plan/);
    expect(see("Riya Sharma", plan)).toMatchObject({ status: "open", count: 2, waiting: 1 });
  });
  it("an edit tells people when the details they depend on change, but not for a new note", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); const edit = (o = {}) => p.updatePlan(db, who("Riya Sharma"), { ...JOURNEY, id: plan, on_date: day(5), ...o });
    edit({ about: "Two bags" }); expect(alerts("Dev Mishra").some(a => /new details/.test(a.text))).toBe(false);
    edit({ at_time: "18:30" }); expect(alerts("Dev Mishra").at(-1)!.text).toMatch(/new details/);
    join("Arjun Verma", plan); expect(() => edit({ places: "1" })).toThrow(/2 people are already in/);
  });
  it("cancelling tells everyone who is in or asked, and closes the chat", () => {
    const plan = out("Riya Sharma"); join("Dev Mishra", plan); answer("Riya Sharma", plan, "Dev Mishra", "accept"); join("Arjun Verma", plan); p.cancelPlan(db, who("Riya Sharma"), form({ id: plan }));
    for (const name of ["Dev Mishra", "Arjun Verma"]) expect(alerts(name).at(-1)).toMatchObject({ text: expect.stringMatching(/Riya Sharma cancelled “Movie on Saturday”/), link: "/outings" });
    expect(see("Riya Sharma", plan)).toBeNull(); expect(channelFor(db, who("Dev Mishra"), slug(plan))).toBeNull();
  });
  it("the one who shared it can't leave, and outsiders have nothing to leave", () => {
    const plan = go("Riya Sharma"); expect(() => leave("Riya Sharma", plan)).toThrow(/Cancel it/); expect(() => leave("Dev Mishra", plan)).toThrow(/not in this plan/);
  });
  it("a deleted account takes its plans along and tells the others", () => {
    const plan = go("Riya Sharma"); join("Dev Mishra", plan); eraseAccount(db, id("Riya Sharma"));
    expect(see("Dev Mishra", plan)).toBeNull(); expect(alerts("Dev Mishra").at(-1)!.text).toMatch(/is cancelled/);
  });
});

describe("finding company", () => {
  it("searches by city, direction and nearby dates", () => {
    const a = go("Riya Sharma"), b = go("Dev Mishra", { on_date: day(6) }), c = go("Arjun Verma", { type: "back" }), d = go("Neha Gupta", { city: "Agra" });
    const list = (f: p.JourneyFilter = {}) => p.journeys(db, who("Karan Singh"), f).map(x => x.id);
    expect(list()).toEqual([a, c, d, b]); expect(list({ city: "kan" })).toEqual([a, c, b]); expect(list({ city: "Kanpur", type: "home" })).toEqual([a, b]);
    expect(list({ city: "%" })).toEqual([]); expect(list({ date: day(7) })).toEqual([b]);
  });
  it("counts other people to the same city around the same date", () => {
    const a = go("Riya Sharma"); join("Dev Mishra", a); go("Arjun Verma", { on_date: day(6), city: "kanpur" }); go("Neha Gupta", { on_date: day(8) });
    const around = (name: string, except = 0) => p.goingAround(db, who(name), { city: "KANPUR", type: "home", date: day(5), except });
    expect([around("Karan Singh"), around("Riya Sharma"), around("Karan Singh", a)]).toEqual([3, 2, 1]);
  });
  it("lets me open the profile of the person behind a plan I can see, listed or not", () => {
    run(db, "delete from messages"); run(db, "update users set listed = 0 where name in ('Nikhil Bansal', 'Arjun Verma')");
    expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))).toBeNull(); const plan = go("Nikhil Bansal"); join("Arjun Verma", plan);
    expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))?.name).toBe("Nikhil Bansal"); expect(p.metInPlan(db, who("Karan Singh"), id("Arjun Verma"))).toBe(false);
    expect(p.metInPlan(db, who("Nikhil Bansal"), id("Arjun Verma"))).toBe(true);
  });
});
