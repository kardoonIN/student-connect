import { beforeEach, expect, it } from "vitest";
import { one, openDb, run, type DB } from "./db";
import { addFlag, decideFlag, openFlags } from "./flags";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
beforeEach(() => { db = openDb(":memory:"); });
const team = { kind: "team", id: 1, reason: "Spam or scam" };

it("only confirmed people report, once, and not themselves", () => {
  expect(() => addFlag(db, who("Pooja Yadav"), team)).toThrow(/confirm/);
  expect(() => addFlag(db, who("Riya Sharma"), team)).toThrow(/yourself/);
  addFlag(db, who("Arjun Verma"), team);
  expect(() => addFlag(db, who("Arjun Verma"), team)).toThrow(/already/);
  expect(() => addFlag(db, who("Arjun Verma"), { ...team, id: 999 })).toThrow(/no longer/);
});
it("only the council sees and decides, never about themselves, and only once", () => {
  addFlag(db, who("Arjun Verma"), team);
  expect(() => openFlags(db, who("Dev Mishra"))).toThrow();
  expect(() => decideFlag(db, who("Dev Mishra"), "team", 1, true)).toThrow();
  expect(openFlags(db, who("Mohit Saxena"))).toHaveLength(1);
  decideFlag(db, who("Mohit Saxena"), "team", 1, true);
  expect(one(db, "select status from teams where id = 1")).toEqual({ status: "removed" });
  expect(() => decideFlag(db, who("Mohit Saxena"), "team", 1, false)).toThrow(/already/);
  addFlag(db, who("Arjun Verma"), { kind: "person", id: id("Mohit Saxena"), reason: "Something else" });
  expect(() => decideFlag(db, who("Mohit Saxena"), "person", id("Mohit Saxena"), false)).toThrow(/about you/);
});
it("a removed team's chat closes for everyone", async () => {
  const { channelFor } = await import("./chat");
  const slug = "group-sample-6";
  expect(channelFor(db, who("Riya Sharma"), slug)).toBeTruthy();
  expect(channelFor(db, who("Arjun Verma"), slug)).toBeNull();
  expect(channelFor(db, who("Aditi Rao"), slug)).toBeNull();
  run(db, "update teams set status = 'removed' where id = 1");
  expect(channelFor(db, who("Riya Sharma"), slug)).toBeNull();
});
