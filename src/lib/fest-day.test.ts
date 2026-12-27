import { beforeEach, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import * as d from "./fest-day";
import { festBySlug } from "./fests";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id, who = (name: string) => loadViewer(db, id(name))!;
const utsav = () => festBySlug(db, "utsav")!, T = todayIST(), at = (time: string, days = 0) => `${addDays(T, days)}T${time}`;
const event = (title: string, from: string, to: string, status = "approved") => Number(run(db, "insert into events (title, about, starts_at, ends_at, venue, kind, fest_id, wing, status, created_by) values (?, '', ?, ?, 'Hall', 'Performance', ?, 'cultural', ?, ?)", title, from, to, utsav().id, status, id("Aditi Rao")).lastInsertRowid);
const match = (a: string, when: string, status: string) => run(db, "insert into matches (sport, title, stage, fest_id, side_a, side_b, score_a, score_b, starts_at, venue, status, created_by) values ('Cricket', '', '', ?, ?, 'B', '40/2', '', ?, 'Ground', ?, ?)", utsav().id, a, when, status, id("Aditi Rao"));
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from events where fest_id is not null"); run(db, "delete from fest_helpers"); run(db, "delete from fest_passes"); run(db, "delete from notifications"); run(db, "update fests set starts_on = ?, ends_on = ? where slug = 'utsav'", T, addDays(T, 1)); });

it("sorts the programme into over, on now and later", () => {
  event("Morning", at("09:00"), at("10:00")); event("Noon", at("11:30"), at("13:00")); event("Evening", at("18:00"), at("20:00")); event("Tomorrow", at("09:00", 1), at("10:00", 1));
  event("Not approved", at("11:00"), at("14:00"), "pending"); match("Live", at("11:00"), "live"); match("Late", at("10:00"), "planned"); match("Off", at("12:00"), "cancelled");
  const slots = d.programme(db, null, utsav(), at("12:00")), of = (s: string) => slots.filter(x => x.state === s).map(x => x.title);
  expect([of("done"), of("now"), of("later")]).toEqual([["Morning"], ["Live v B", "Noon"], ["Late v B", "Evening", "Tomorrow"]]);
  expect(d.nextUp(slots, at("12:00")).map(s => s.title)).toEqual(["Evening"]); // today only, and not the late match
  expect(d.nextUp(slots, at("19:00")).map(s => s.title)).toEqual(["Tomorrow"]);
  expect(d.nextUp(slots, at("11:00", 1))).toEqual([]);
  expect(d.days(slots, undefined).open).toBe(T); expect(d.days(slots, addDays(T, 1)).open).toBe(addDays(T, 1)); expect(d.days(slots, "x' or 1").open).toBe(T);
  // An event ends at its end time, not a minute later.
  expect(d.programme(db, null, utsav(), at("13:00")).find(s => s.title === "Noon")!.state).toBe("done");
});
it("tells the time in words", () => {
  expect([d.span(at("12:00"), at("12:25")), d.span(at("12:00"), at("13:00")), d.span(at("23:30"), at("01:40", 1)), d.span(at("12:00"), at("12:00"))]).toEqual(["25 minutes", "1 hour", "2 hours 10 minutes", "1 minute"]);
  expect(d.share({ at: at("12:00"), end: at("14:00") }, at("12:30"))).toBe(0.25); expect(d.share({ at: at("12:00"), end: null }, at("12:30"))).toBe(0);
});
it("only the fest's own team writes the message, and it reaches pass holders, volunteers and people who are going", () => {
  const fest = utsav().id, e = event("Night", at("23:58"), at("23:59", 1));
  run(db, "insert into fest_passes (fest_id, user_id, code) values (?, ?, 'A')", fest, id("Riya Sharma"));
  run(db, "insert into fest_helpers (fest_id, user_id, area, status) values (?, ?, 'stage', 'in'), (?, ?, 'stage', 'asked')", fest, id("Karan Singh"), fest, id("Farhan Khan"));
  run(db, "insert into rsvps (event_id, user_id) values (?, ?)", e, id("Arjun Verma"));
  for (const name of ["Riya Sharma", "Karan Singh", "Vikram Chauhan", "Dev Mishra", "Pooja Yadav"]) expect(() => d.setAlert(db, who(name), { id: fest, text: "Hi" }), name).toThrow(/council team/);
  expect(utsav().alert).toBe("");
  d.setAlert(db, who("Sana Ali"), { id: fest, text: "The dance is in the open theatre now." });
  expect(all<{ name: string }>(db, "select u.name from notifications n join users u on u.id = n.user_id order by u.name").map(x => x.name)).toEqual(["Arjun Verma", "Karan Singh", "Riya Sharma"]);
  expect(d.alertOf(utsav())).toMatch(/open theatre/); expect(d.alertOf(utsav(), addDays(T, 1))).toBeNull(); // yesterday's news is not news
  expect(d.festsToday(db, null)[0]).toMatchObject({ fest: { slug: "utsav" }, alert: expect.stringMatching(/theatre/) });
  expect(one(db, "select action from audit_log order by id desc limit 1")).toEqual({ action: "Sent fest message" });
  d.setAlert(db, who("Aditi Rao"), { id: fest, text: "" }); expect(d.alertOf(utsav())).toBeNull();
  run(db, "update fests set starts_on = null, ends_on = null where id = ?", fest);
  expect(() => d.setAlert(db, who("Aditi Rao"), { id: fest, text: "Hi" })).toThrow(/dates/); expect(d.festsToday(db, null)).toEqual([]);
});
