import { beforeEach, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { checkPassword } from "./password";
import { loadViewer } from "./permissions";
import { applyReset, changePassword, createReset, resetFor } from "./reset";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const token = (path: string) => path.split("/").at(-1)!;
const hash = (name: string) => one<{ password_hash: string }>(db, "select password_hash from users where name = ?", name)!.password_hash;
beforeEach(() => { db = openDb(":memory:"); });

it("only the General Secretary and admin make links, never for themselves, and only an admin for an admin", () => {
  for (const name of ["Riya Sharma", "Dev Mishra", "Mohit Saxena"]) expect(() => createReset(db, who(name), id("Arjun Verma")), name).toThrow();
  expect(() => createReset(db, who("Aditi Rao"), id("Aditi Rao"))).toThrow();
  expect(() => createReset(db, who("Aditi Rao"), id("Platform Admin"))).toThrow();
  for (const name of ["Tara Srivastava", "Mohit Saxena", "Sana Ali"]) expect(() => createReset(db, who("Aditi Rao"), id(name)), name).toThrow(/cannot do this/);
  expect(createReset(db, who("Platform Admin"), id("Tara Srivastava"))).toMatch(/^\/reset\//);
  expect(createReset(db, who("Aditi Rao"), id("Arjun Verma"))).toMatch(/^\/reset\/[a-f0-9]{64}$/);
});
it("a link works once, signs out old sessions, and is stored only as a hash", () => {
  const t = token(createReset(db, who("Aditi Rao"), id("Arjun Verma")));
  expect(JSON.stringify(all(db, "select * from resets"))).not.toContain(t);
  run(db, "insert into sessions (token, user_id, expires_at) values ('x', ?, '2999-01-01')", id("Arjun Verma"));
  expect(() => applyReset(db, t, { password: "short" })).toThrow(/8 characters/);
  applyReset(db, t, { password: "a-new-password" });
  expect(checkPassword("a-new-password", hash("Arjun Verma"))).toBe(true);
  expect(all(db, "select 1 from sessions where user_id = ?", id("Arjun Verma"))).toEqual([]);
  expect(() => applyReset(db, t, { password: "another-password" })).toThrow(/already used/);
});
it("refuses an expired, replaced or made-up link", () => {
  const first = token(createReset(db, who("Aditi Rao"), id("Arjun Verma"))), second = token(createReset(db, who("Aditi Rao"), id("Arjun Verma")));
  expect(resetFor(db, first)).toBeUndefined();
  expect(resetFor(db, "0".repeat(64))).toBeUndefined();
  run(db, "update resets set expires_at = datetime('now', '-1 minute')");
  expect(resetFor(db, second)).toBeUndefined();
});
it("changing my own password needs the current one", () => {
  const form = (current: string, password: string) => { const f = new FormData(); f.set("current", current); f.set("password", password); return f; };
  changePassword(db, who("Riya Sharma"), form("", "first-password"));
  expect(() => changePassword(db, who("Riya Sharma"), form("wrong", "next-password"))).toThrow(/not correct/);
  changePassword(db, who("Riya Sharma"), form("first-password", "next-password"));
  expect(checkPassword("next-password", hash("Riya Sharma"))).toBe(true);
  // Every other device is signed out, and nobody else is.
  for (const [t, name] of [["here", "Riya Sharma"], ["old phone", "Riya Sharma"], ["other", "Dev Mishra"]]) run(db, "insert into sessions (token, user_id, expires_at) values (?, ?, '2999-01-01')", t, id(name));
  changePassword(db, who("Riya Sharma"), form("next-password", "third-password"), "here");
  expect(all<{ token: string }>(db, "select token from sessions order by token").map(s => s.token)).toEqual(["here", "other"]);
});
