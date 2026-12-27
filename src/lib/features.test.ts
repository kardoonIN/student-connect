import fs from "node:fs";
import path from "node:path";
import { beforeEach, expect, it } from "vitest";
import { clashes } from "./clashes";
import { one, openDb, run, type DB } from "./db";
import { FEATURES, featuresFor, newFeatures, NOT_LISTED } from "./features";
import { hallOf, halls, retireHall, saveHall } from "./halls";
import { loadViewer } from "./permissions";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!, titles = (v: ReturnType<typeof who> | null, q?: string) => featuresFor(v, q).map(f => f.title);
beforeEach(() => { db = openDb(":memory:"); });

/** Every page of the app as an address, such as /events/[id]/pass. */
function pages(dir = path.join(process.cwd(), "src/app"), at = ""): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? pages(path.join(dir, f.name), `${at}/${f.name}`) : f.name === "page.tsx" ? [at || "/"] : []);
}
it("the guide knows every page, and every entry leads to a page", () => {
  const real = pages(), listed = [...FEATURES.map(f => f.href.split(/[?#]/)[0]), ...Object.keys(NOT_LISTED)];
  expect(real.filter(p => !listed.some(l => p === l || (l !== "/" && p.startsWith(l + "/"))))).toEqual([]);
  const fits = (p: string, l: string) => new RegExp(`^${p.replace(/\[[^\]]+\]/g, "[^/]+")}$`).test(l) || p.startsWith(l + "/");
  expect(listed.filter(l => !real.some(p => fits(p, l)))).toEqual([]);
  expect(new Set(FEATURES.map(f => f.title)).size).toBe(FEATURES.length);
});
it("tells nobody about tools they cannot use, also not in the search", () => {
  const secret = ["Council", "Activity log", "Halls", "Posts and people"];
  for (const v of [null, who("Riya Sharma"), who("Neha Gupta")]) for (const t of secret) { expect(titles(v)).not.toContain(t); expect(titles(v, t)).not.toContain(t); }
  expect(titles(who("Aditi Rao"))).toEqual(expect.arrayContaining(secret)); expect(titles(who("Mohit Saxena"))).toContain("Halls"); expect(titles(who("Mohit Saxena"))).not.toContain("Activity log"); // only the heads read the record
  expect(titles(who("Neha Gupta"))).toContain("Club desk"); expect(titles(who("Riya Sharma"))).not.toContain("Club desk");
  expect(titles(who("Riya Sharma"), "mess FOOD")).toEqual(["My hostel"]); expect(titles(null, "zzz")).toEqual([]);
});
it("new things stay new for six weeks", () => { expect(newFeatures(null, "2026-12-28").length).toBeGreaterThan(0); expect(newFeatures(null, "2027-03-01")).toEqual([]); expect(newFeatures(null, "2026-12-01")).toEqual([]); });

it("only the council keeps the halls, and no name means two halls", () => {
  expect(() => saveHall(db, who("Neha Gupta"), { name: "Hall X" })).toThrow(/council/);
  const gs = who("Mohit Saxena"); saveHall(db, gs, { name: "Lecture Hall 2", also: "LH 2, LH-2, L2", building: "Block A" }); saveHall(db, gs, { name: "Lecture Hall 12", also: "LH 12" });
  const list = halls(db), [two] = list.filter(h => h.name === "Lecture Hall 2");
  expect(hallOf(list, "lh2, first floor")?.name).toBe("Lecture Hall 2"); expect(hallOf(list, "LH 12")?.name).toBe("Lecture Hall 12"); expect(hallOf(list, "LH")).toBeUndefined();
  expect(() => saveHall(db, gs, { name: "Room Z", also: "lh-2" })).toThrow(/already means Lecture Hall 2/); expect(() => saveHall(db, gs, { name: "Sample College campus" })).toThrow(/too general/);
  saveHall(db, gs, { id: two.id, name: "Lecture Hall 2", also: "LH 2, Old seminar room" }); expect(hallOf(halls(db), "old seminar room")?.id).toBe(two.id);
  run(db, "insert into events (title, about, venue, starts_at, ends_at, status, created_by) values ('Talk', 'x', 'LH 2', '2027-03-01T17:00', '2027-03-01T18:00', 'approved', 1)");
  const see = () => clashes(db, gs, { venue: "Lecture Hall 2", starts_at: "2027-03-01T17:30", ends_at: "2027-03-01T19:00", fest_id: null } as never).filter(c => (c as { hall?: boolean }).hall).length;
  expect(see()).toBe(1); expect(() => retireHall(db, who("Riya Sharma"), two.id)).toThrow(/council/);
  retireHall(db, gs, two.id); expect(halls(db)).toHaveLength(1); expect(see()).toBe(0);
});
