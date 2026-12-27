import { beforeEach, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { addFlag, decideFlag } from "./flags";
import * as l from "./listings";
import { blockPerson, findPerson } from "./people";
import { loadViewer } from "./permissions";
import { canServePhoto } from "./posts";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const photo = { name: "a".repeat(32) + ".webp", width: 10, height: 10 };
const post = (name: string, o = {}, pic: typeof photo | null = null) => l.createListing(db, who(name), { kind: "lost", title: "Blue umbrella", about: "Wooden handle", place: "Library", ...(pic && { photo_alt: "An umbrella" }), ...o }, pic);
const titles = (name: string, f = {}) => l.listings(db, who(name), f).map(x => x.title);
const block = (a: string, b: string) => { const f = new FormData(); f.set("id", String(id(b))); return blockPerson(db, who(a), f); };
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from listings"); });

it("shows posts to confirmed people only, newest first, by kind and by words", () => {
  const a = post("Dev Mishra"); post("Riya Sharma", { kind: "sell", title: "Old cycle", about: "", price: "1500" });
  expect(titles("Arjun Verma")).toEqual(["Old cycle", "Blue umbrella"]); expect(titles("Arjun Verma", { kinds: ["lost", "found"] })).toEqual(["Blue umbrella"]);
  expect(titles("Arjun Verma", { q: "wooden" })).toEqual(["Blue umbrella"]); expect(titles("Arjun Verma", { q: "%" })).toEqual([]);
  for (const v of [null, who("Pooja Yadav")]) { expect(l.listings(db, v)).toEqual([]); expect(l.getListing(db, v, a)).toBeNull(); }
  expect(() => post("Pooja Yadav")).toThrow(/confirm your account/);
});
it("a price is kept only for something to sell", () => {
  expect(l.getListing(db, who("Dev Mishra"), post("Dev Mishra", { price: "50" }))!.price).toBeNull();
  expect(l.getListing(db, who("Dev Mishra"), post("Dev Mishra", { kind: "sell", price: "50" }))!.price).toBe(50);
  expect(() => post("Dev Mishra", { kind: "sell", price: "-5" })).toThrow(/whole rupees/);
});
it("hides posts of blocked, suspended and long silent people", () => {
  const a = post("Dev Mishra"); block("Riya Sharma", "Dev Mishra");
  expect(titles("Riya Sharma")).toEqual([]); expect(l.getListing(db, who("Riya Sharma"), a)).toBeNull();
  post("Riya Sharma", { title: "Red scarf" }); expect(titles("Dev Mishra")).toEqual(["Blue umbrella"]);
  run(db, "update listings set created_at = datetime('now', '-61 days') where id = ?", a); expect(titles("Arjun Verma")).toEqual(["Red scarf"]); expect(l.getListing(db, who("Dev Mishra"), a)?.mine).toBe(true);
  run(db, "update users set suspended = 1 where name = 'Riya Sharma'"); expect(titles("Arjun Verma")).toEqual([]);
});
it("serves a photo only to people who can see the post, and only while it is open", () => {
  const a = post("Dev Mishra", {}, photo), opens = (name: string | null) => canServePhoto(db, photo.name, name ? who(name) : null);
  expect([opens("Arjun Verma"), opens("Dev Mishra"), opens(null), opens("Pooja Yadav")]).toEqual([true, true, false, false]);
  block("Dev Mishra", "Riya Sharma"); expect(opens("Riya Sharma")).toBe(false);
  expect(l.endListing(db, who("Dev Mishra"), { id: a, how: "done" })).toBe(photo.name); expect(opens("Arjun Verma")).toBe(false);
  expect(() => post("Dev Mishra", { photo_alt: "" }, photo)).toThrow(/in the photo/);
});
it("only the person who posted it ends it", () => {
  const a = post("Dev Mishra");
  for (const name of ["Riya Sharma", "Aditi Rao", "Platform Admin", "Pooja Yadav"]) for (const how of ["done", "removed"]) expect(() => l.endListing(db, who(name), { id: a, how }), name).toThrow(/posted this/);
  l.endListing(db, who("Dev Mishra"), { id: a, how: "done" }); expect(titles("Arjun Verma")).toEqual([]); expect(l.getListing(db, who("Arjun Verma"), a)).toBeNull(); expect(l.getListing(db, who("Dev Mishra"), a)?.status).toBe("done");
  l.endListing(db, who("Dev Mishra"), { id: a, how: "removed" }); expect(l.getListing(db, who("Dev Mishra"), a)).toBeNull();
});
it("allows eight open posts", () => { for (let i = 0; i < 8; i++) post("Dev Mishra"); expect(() => post("Dev Mishra")).toThrow(/8 open posts/); });
it("can be reported and taken down, with its photo", () => {
  const a = post("Dev Mishra", {}, photo); addFlag(db, who("Arjun Verma"), { kind: "listing", id: a, reason: "Spam or scam" });
  expect(() => decideFlag(db, who("Arjun Verma"), "listing", a, true)).toThrow(); decideFlag(db, who("Mohit Saxena"), "listing", a, true);
  expect(l.getListing(db, who("Dev Mishra"), a)).toBeNull(); expect(canServePhoto(db, photo.name, who("Arjun Verma"))).toBe(false);
  expect(all<{ text: string }>(db, "select text from notifications where user_id = ?", id("Dev Mishra")).at(-1)!.text).toBe("The council took down your post: Blue umbrella");
  block("Dev Mishra", "Riya Sharma"); expect(() => addFlag(db, who("Riya Sharma"), { kind: "listing", id: post("Dev Mishra"), reason: "Spam or scam" })).toThrow(/no longer exists/);
});
it("a person who is not in search can be contacted about what they posted", () => {
  run(db, "delete from messages"); run(db, "update users set listed = 0 where name = 'Nikhil Bansal'"); expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))).toBeNull();
  post("Nikhil Bansal"); expect(findPerson(db, who("Karan Singh"), id("Nikhil Bansal"))?.name).toBe("Nikhil Bansal");
});
