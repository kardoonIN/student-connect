import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { BODIES, FESTS, HOSTELS } from "../college/campus";
import { setUpCampus } from "./campus-setup";
import { CLUB_FACTS } from "./club-facts";
import { all, one, openDb, run } from "./db";
import { migrate, MIGRATIONS } from "./migrations";
import { PROGRAMMES } from "./options";
import { SCHEMA } from "./schema";

it("brings an old database up to date without losing data or a club's own words", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("pragma foreign_keys = on;" + SCHEMA);
  db.exec(`insert into users (id, name, email, kind, year, branch, verified) values (1, 'Old User', 'o@sample.test', 'student', 2, 'CSE', 1);
    insert into clubs (id, slug, name, about) values (1, 'rangmanch', 'Rangmanch', '[About this club, to be written by its coordinators]'), (2, 'shutter', 'Shutter', 'Our own words.');
    insert into channels (id, slug, name, kind) values (7, 'general', 'General', 'campus');
    insert into messages (id, channel_id, user_id, body) values (3, 7, 1, 'still here')`);
  migrate(db, false);
  migrate(db, false);
  expect(one(db, "select body, reply_to from messages join channels c on c.id = channel_id where c.slug = 'general'")).toEqual({ body: "still here", reply_to: null });
  expect(one<{ about: string }>(db, "select about from clubs where slug = 'rangmanch'")!.about).toMatch(/stage plays/);
  expect(one<{ about: string }>(db, "select about from clubs where slug = 'shutter'")!.about).toBe("Our own words.");
  expect(one(db, "select 1 from channels where slug = 'electrical-society-members' and kind = 'club_members'")).toBeTruthy();
  expect(one(db, "select for_whom, about from hostels where slug = 'yamuna'")).toEqual({ for_whom: "boys", about: "First-year boys live here." });
  expect(one<{ how_to_join: string }>(db, "select how_to_join from clubs where slug = 'sargam'")!.how_to_join).toMatch(/two rounds/);
  expect(one(db, "select count(*) n from hostels")).toEqual({ n: HOSTELS.length });
  expect(one(db, "select 1 from channels where slug = 'class-cse-2' and branch = 'CSE' and year = 2")).toBeTruthy();
  expect(db.prepare("pragma foreign_key_check").all()).toEqual([]);
  expect(one(db, "pragma foreign_keys")).toEqual({ foreign_keys: 1 });
});
it("a fresh database has every club once, with two chats each", () => {
  const db = openDb(":memory:"), n = Object.keys(CLUB_FACTS).length + BODIES.length;
  expect(one(db, "select count(*) n from clubs")).toEqual({ n });
  expect(one(db, "select count(*) n from channels where club_id is not null")).toEqual({ n: n * 2 });
});
it("the old hostel posts get their real titles, and nobody gains access", () => {
  const db = openDb(":memory:");
  run(db, "insert into roles (id, user_id, role, hostel_id, title) values (901, 1, 'hostel_secretary', 1, 'Hostel secretary')");
  run(db, "delete from roles where hostel_id is not null and id != 901");
  run(db, "insert into roles (id, user_id, role, hostel_id, title) values (902, 2, 'mess_secretary', 1, 'Mess secretary')");
  db.exec(MIGRATIONS[7] as string);
  migrate(db, false); // A database that is up to date stays as it is.
  expect(all(db, "select id, role, title from roles where id > 900 order by id")).toEqual([{ id: 901, role: "mess_secretary", title: "Mess secretary" }, { id: 902, role: "mess_member", title: "Mess member" }]);
});
it("campus data is added once, with the right council wing and no invented dates", () => {
  const db = openDb(":memory:"), counts = () => ["clubs", "channels", "hostels", "fests"].map(t => one<{ n: number }>(db, `select count(*) n from ${t}`)!.n);
  const before = counts();
  run(db, "update clubs set about = 'We wrote this ourselves.', source = '' where slug = 'electrical-society'");
  setUpCampus(db);
  expect(counts()).toEqual(before);
  expect(before.slice(2)).toEqual([HOSTELS.length, FESTS.length]);
  expect(one<{ about: string }>(db, "select about from clubs where slug = 'electrical-society'")!.about).toBe("We wrote this ourselves.");
  const wing = (slug: string) => one<{ wing: string }>(db, "select wing from clubs where slug = ?", slug)!.wing;
  expect(["robotics", "sargam", "sports-club", "quill", "aero", "placement-cell"].map(wing)).toEqual(["technical", "cultural", "sports", "technical", "technical", "service"]);
  expect(all(db, "select 1 from fests where starts_on is not null")).toEqual([]);
  expect(one(db, "select count(*) n from channels where kind = 'class'")).toEqual({ n: PROGRAMMES.reduce((s, p) => s + p.years, 0) });
});
