import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { backupDaily, checkCopy, restore } from "./backup";
import { all, one, openDb, run, type DB } from "./db";

let dir: string, data: string, copies: string, db: DB;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-")); data = path.join(dir, "data"); copies = path.join(data, "auto-backup");
  for (const f of ["uploads", "photos"]) fs.mkdirSync(path.join(data, f), { recursive: true });
  db = openDb(path.join(data, "student-connect.db"));
  // The made-up papers point to files that only the demo makes.
  all<{ file_name: string | null }>(db, "select file_name from papers").forEach(p => p.file_name && fs.writeFileSync(path.join(data, "uploads", p.file_name), `paper ${p.file_name}`));
  fs.writeFileSync(path.join(data, "uploads", "one.pdf"), "first"); fs.writeFileSync(path.join(data, "photos", "a.webp"), "photo");
});
afterEach(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

it("keeps one full copy a day for a week and touches nothing else", () => {
  backupDaily(db, data, "2027-01-01");
  fs.writeFileSync(path.join(copies, "my notes.txt"), "keep me");
  fs.writeFileSync(path.join(copies, "2026-12-30.db"), "an old kind of copy");
  fs.mkdirSync(path.join(copies, "2027-01-07.part"));
  expect(backupDaily(db, data, "2027-01-01")).toBe(false);
  for (const day of ["2027-01-02", "2027-01-07", "2027-01-08"]) expect(backupDaily(db, data, day)).toBe(true);
  expect(fs.readdirSync(copies).sort()).toEqual(["2027-01-02", "2027-01-07", "2027-01-08", "my notes.txt"]);
});

it("brings the database, the papers and the photos back into an empty folder, and refuses any other", () => {
  backupDaily(db, data, "2027-01-01");
  const copy = path.join(copies, "2027-01-01"), to = path.join(dir, "fresh"), users = "select count(*) n from users", before = one(db, users);
  // Losing the originals does not touch the copy.
  fs.rmSync(path.join(data, "uploads"), { recursive: true }); run(db, "update users set headline = 'later' where id = 1");
  const list = restore(copy, to);
  expect(fs.readFileSync(path.join(to, "uploads", "one.pdf"), "utf8")).toBe("first"); expect(fs.readFileSync(path.join(to, "photos", "a.webp"), "utf8")).toBe("photo");
  const again = openDb(path.join(to, "student-connect.db"));
  expect(one(again, users)).toEqual(before); expect(list.tables.users).toBe((before as { n: number }).n);
  expect(one(again, "select 1 from users where headline = 'later'")).toBeUndefined();
  again.close();
  expect(() => restore(copy, data)).toThrow(/empty folder/);
});

it("notices a missing file, a changed file and a paper without its file", () => {
  backupDaily(db, data, "2027-01-01");
  const copy = path.join(copies, "2027-01-01"), one = path.join(copy, "uploads", "one.pdf");
  expect(checkCopy(copy)).toEqual([]);
  fs.rmSync(one); expect(checkCopy(copy)).toEqual(["Missing: uploads/one.pdf"]);
  fs.writeFileSync(one, "other"); expect(checkCopy(copy)).toEqual(["Changed: uploads/one.pdf"]);
  expect(() => restore(copy, path.join(dir, "fresh"))).toThrow(/not good/); expect(fs.existsSync(path.join(dir, "fresh"))).toBe(false);
  run(db, "update papers set file_name = 'gone.pdf' where id = (select min(id) from papers)"); backupDaily(db, data, "2027-01-02");
  expect(checkCopy(path.join(copies, "2027-01-02"))).toEqual(["A paper has no file: gone.pdf"]);
  expect(checkCopy(dir)).toHaveLength(1);
});
