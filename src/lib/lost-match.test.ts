import { beforeEach, expect, it } from "vitest";
import { myActivity } from "./activity";
import { all, one, openDb, run, type DB } from "./db";
import { createListing, endListing, getListing } from "./listings";
import { fit, lostMatches } from "./lost-match";
import { blockPerson } from "./people";
import { loadViewer } from "./permissions";

let db: DB;
const id = (n: string) => one<{ id: number }>(db, "select id from users where name = ?", n)!.id, who = (n: string) => loadViewer(db, id(n))!, [A, B, C] = ["Riya Sharma", "Dev Mishra", "Arjun Verma"];
const post = (n: string, kind: string, title: string, o = {}) => createListing(db, who(n), { kind, title, about: "", place: "", ...o }, null);
const told = (n: string) => all<{ text: string; link: string }>(db, "select text, link from notifications where user_id = ? and link like '/pass-on/%' order by id", id(n));
const see = (n: string, l: number) => lostMatches(db, who(n), getListing(db, who(n), l)!).map(m => m.title);
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from listings"); run(db, "delete from notifications"); });

it("knows one thing by its different names, and never goes by colour alone", () => {
  const p = (title: string, about = "", place = "") => ({ title, about, place });
  for (const [a, b] of [["Black wallet", "A purse"], ["ID card", "Identity card"], ["My ID-card", "id cards"], ["Keys", "Bunch of keys"], ["AirPods", "White earbuds"], ["Casio calculator", "calci"], ["Water bottles", "Blue bottle"], ["Lab coat", "labcoat"], ["चश्मा", "काला चश्मा"]]) expect(fit(p(a), p(b)), `${a} ${b}`).toBeGreaterThan(0);
  for (const [a, b] of [["Black wallet", "Black bottle"], ["Lost my keys", "Lost my phone"], ["[Sample] Ring", "[Sample] Watch"], ["Blue bag", "Blue umbrella"]]) expect(fit(p(a), p(b)), `${a} ${b}`).toBe(0);
  expect(fit(p("Wallet", "black", "Library"), p("Wallet", "black", "library"))).toBeGreaterThan(fit(p("Wallet", "black", "Library"), p("Wallet", "brown", "Canteen")));
});

it("tells the person who lost it when it is found, and the finder when its loss is posted later", () => {
  const lost = post(A, "lost", "Black wallet"), found = post(B, "found", "Purse near the canteen");
  expect(told(A)).toEqual([{ text: "Someone found “Purse near the canteen”. It may be yours.", link: `/pass-on/${found}` }]); expect(told(B)).toEqual([]);
  expect(see(A, lost)).toEqual(["Purse near the canteen"]); expect(see(B, found)).toEqual(["Black wallet"]);
  expect(myActivity(db, who(A)).find(a => a.key === `l${lost}`)).toMatchObject({ turn: "me", href: `/pass-on/${lost}` });
  const later = post(C, "lost", "Brown wallet"); expect(told(B)).toEqual([{ text: "Someone lost “Brown wallet”. It may be what you found.", link: `/pass-on/${later}` }]);
  endListing(db, who(B), { id: found, how: "done" }); expect(see(A, lost)).toEqual([]); expect(myActivity(db, who(A)).find(a => a.key === `l${lost}`)!.turn).toBe("them");
});

it("stays quiet for other things, other kinds, my own posts, blocked people and accounts that are not confirmed", () => {
  post(A, "lost", "Umbrella"); post(B, "found", "Calculator"); post(B, "sell", "Umbrella"); post(A, "found", "Umbrella"); expect(told(A)).toEqual([]);
  const f = new FormData(); f.set("id", String(id(B))); blockPerson(db, who(A), f); const x = post(B, "found", "Blue umbrella"); expect(told(A)).toEqual([]); expect(see(B, x)).toEqual([]);
  run(db, "update users set suspended = 1 where id = ?", id(A)); post(C, "found", "Umbrella"); expect(told(A)).toEqual([]);
});
