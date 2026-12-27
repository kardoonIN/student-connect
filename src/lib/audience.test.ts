import { beforeEach, expect, it } from "vitest";
import { canSee, detailSql, privacyOf, visibleSql } from "./audience";
import { all, one, openDb, run, type DB } from "./db";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const RIYA = "Riya Sharma", ARJUN = "Arjun Verma", DEV = "Dev Mishra";
beforeEach(() => {
  db = openDb(":memory:");
  run(db, "update users set city = '', birthday = '', privacy = '{}'"); // Without what the sample people chose.
  const { lastInsertRowid } = run(db, "insert into channels (slug, name, kind) values ('t', '', 'talk')");
  run(db, "insert into talks (channel_id, from_id, to_id, status) values (?, ?, ?, 'accepted')", lastInsertRowid, id(RIYA), id(ARJUN));
});
const sees = (viewer: string, audience: string) => canSee(db, who(viewer), id(RIYA), audience);

it("everyone, connections, circle and only me", () => {
  expect(sees(DEV, "everyone")).toBe(true);
  expect(sees(ARJUN, "connections")).toBe(true);
  expect(sees(DEV, "connections")).toBe(false);
  expect(sees(ARJUN, "circle")).toBe(false); // connected, but not in the circle
  run(db, "insert into circle (owner_id, member_id) values (?, ?)", id(RIYA), id(ARJUN));
  expect(sees(ARJUN, "circle")).toBe(true);
  expect(canSee(db, who(RIYA), id(ARJUN), "circle")).toBe(false); // it does not work the other way round
  expect(sees(ARJUN, "me")).toBe(false);
  for (const a of ["everyone", "connections", "circle", "me"]) expect(sees(RIYA, a), a).toBe(true);
  expect(sees(ARJUN, "something-else")).toBe(false);
});
it("the council, unconfirmed people, visitors and blocked people get nothing extra", () => {
  for (const name of ["Aditi Rao", "Platform Admin"]) { expect(sees(name, "circle")).toBe(false); expect(sees(name, "connections")).toBe(false); }
  expect(sees("Pooja Yadav", "everyone")).toBe(false);
  expect(canSee(db, null, id(RIYA), "everyone")).toBe(false);
  run(db, "insert into blocks (user_id, blocked_id) values (?, ?)", id(RIYA), id(ARJUN));
  expect(sees(ARJUN, "everyone")).toBe(false);
  expect(canSee(db, who(RIYA), id(ARJUN), "everyone")).toBe(false);
});
it("birthday and home city stay hidden until the person shares them", () => {
  expect(privacyOf(who(RIYA).user)).toMatchObject({ birthday: "me", city: "me", bio: "everyone" });
  const list = (viewer: string) => all<{ name: string }>(db, `select u.name from users u where u.birthday != '' and ${visibleSql("u.id", detailSql("u", "birthday"), id(viewer))}`).map(u => u.name);
  run(db, "update users set birthday = '12-24' where id = ?", id(RIYA));
  expect(list(ARJUN)).toEqual([]);
  run(db, `update users set privacy = '{"birthday":"connections"}' where id = ?`, id(RIYA));
  expect(list(ARJUN)).toEqual([RIYA]);
  expect(list(DEV)).toEqual([]);
});
