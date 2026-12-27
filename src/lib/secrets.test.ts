import { afterEach, expect, it, vi } from "vitest";
import { cookieSecure, demoAllowed, startProblems } from "./config";
import { all, one, openDb, run } from "./db";
import { lockAgain } from "./jobs";
import { MIGRATIONS } from "./migrations";
import { isOldLock, lock, unlock } from "./secrets";

const KEY = (id: number, c: string) => `${id}:${c.repeat(64)}`;
afterEach(() => vi.unstubAllEnvs());

it("opens only in the row it was locked for, and never after a change", () => {
  const locked = lock("the key", "two-step:7");
  expect(locked).not.toContain("the key"); expect(lock("the key", "two-step:7")).not.toBe(locked);
  expect(unlock(locked, "two-step:7")).toBe("the key"); expect(unlock(locked, "two-step:8")).toBeNull();
  const cut = locked.split("."); cut[4] = (cut[4][0] === "A" ? "B" : "A") + cut[4].slice(1); expect(unlock(cut.join("."), "two-step:7")).toBeNull();
  for (const bad of ["", "the key", "v1.1.a", "v1.1.a.b.c"]) expect(unlock(bad, "two-step:7")).toBeNull();
});

it("a new key takes over without anyone setting up two-step sign-in again", () => {
  const db = openDb(":memory:"), id = one<{ id: number }>(db, "select min(id) id from users")!.id, saved = () => one<{ secret: string }>(db, "select secret from two_steps")!.secret;
  vi.stubEnv("SC_SECRET_KEYS", KEY(1, "a"));
  run(db, "insert into two_steps (user_id, secret, session) values (?, ?, '')", id, lock("abc", `two-step:${id}`));
  vi.stubEnv("SC_SECRET_KEYS", `${KEY(2, "b")},${KEY(1, "a")}`);
  expect(isOldLock(saved())).toBe(true); lockAgain(db); expect(isOldLock(saved())).toBe(false);
  vi.stubEnv("SC_SECRET_KEYS", KEY(2, "b")); expect(unlock(saved(), `two-step:${id}`)).toBe("abc");
  vi.stubEnv("SC_SECRET_KEYS", KEY(3, "c")); expect(unlock(saved(), `two-step:${id}`)).toBeNull();
});

it("the upgrade locks keys that were readable, and keeps them working", () => {
  const db = openDb(":memory:"), id = one<{ id: number }>(db, "select min(id) id from users")!.id, secret = "ab".repeat(20);
  run(db, "insert into two_steps (user_id, secret, session) values (?, ?, '')", id, secret);
  const step = MIGRATIONS[14]; expect(typeof step).toBe("function"); (step as (d: typeof db) => void)(db);
  const now = one<{ secret: string }>(db, "select secret from two_steps")!.secret;
  expect(now).not.toContain(secret); expect(unlock(now, `two-step:${id}`)).toBe(secret);
});

it("a public server does not start without its own keys, folders and with the demo on", () => {
  const good = { NODE_ENV: "production", SC_SECRET_KEYS: KEY(1, "a"), SC_DATA_DIR: "/srv/data", SC_BACKUP_DIR: "/mnt/copies" };
  expect(startProblems(good)).toEqual([]); expect(demoAllowed(good)).toBe(false); expect(cookieSecure(good)).toBe(true);
  expect(startProblems({ NODE_ENV: "production" })).toHaveLength(3);
  expect(startProblems({ ...good, SC_DEMO: "1" })).toHaveLength(1); expect(demoAllowed({ ...good, SC_DEMO: "1" })).toBe(false);
  expect(startProblems({ ...good, SC_SECRET_KEYS: "1:abc" })).toHaveLength(1); expect(startProblems({ ...good, SC_BACKUP_DIR: "/srv/data/copies" })).toHaveLength(1);
  expect(startProblems({ NODE_ENV: "development" })).toEqual([]); expect(startProblems({ NODE_ENV: "production", SC_LOCAL: "1" })).toEqual([]);
});

it("nobody can change or erase the activity record", () => {
  const db = openDb(":memory:"); run(db, "insert into audit_log (action, target) values ('Test', 'x')");
  expect(() => run(db, "update audit_log set action = 'Other'")).toThrow(/cannot be changed/); expect(() => run(db, "delete from audit_log")).toThrow(/cannot be erased/);
  expect(all(db, "select 1 from audit_log where action = 'Test'")).toHaveLength(1);
});
