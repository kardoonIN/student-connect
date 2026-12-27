import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
// With endings, because scripts/restore.mts runs this file without Next.js.
import { addDays, todayIST } from "./format.ts";

// One full copy a day: the database, the uploaded papers and the photos, with a list that proves nothing is missing.

const KEEP_DAYS = 7, FOLDERS = ["uploads", "photos"], DAY = /^\d{4}-\d\d-\d\d(\.db)?$/;
export type Manifest = { day: string; tables: Record<string, number>; files: Record<string, { size: number; time: number; sha256: string }> };

const sha = (file: string) => createHash("sha256").update(fs.readFileSync(/*turbopackIgnore: true*/ file)).digest("hex");
const counts = (db: DatabaseSync) => Object.fromEntries((db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name").all() as { name: string }[])
  .map(t => [t.name, (db.prepare(`select count(*) n from "${t.name}"`).get() as { n: number }).n]));
const readList = (folder: string): Manifest | null => { try { return JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ folder, "list.json"), "utf8")); } catch { return null; } };

/** `into` is the folder for the daily copies. Copies older than a week are erased, so a deleted account is gone from them too. */
export function backupDaily(db: DatabaseSync, data: string, day = todayIST(), into = process.env.SC_BACKUP_DIR ?? path.join(/*turbopackIgnore: true*/ data, "auto-backup")): boolean {
  const done = path.join(/*turbopackIgnore: true*/ into, day), part = done + ".part";
  if (fs.existsSync(/*turbopackIgnore: true*/ done)) return false;
  // Written under another name first, so a copy that was cut short is never taken for a good one.
  fs.rmSync(/*turbopackIgnore: true*/ part, { recursive: true, force: true });
  fs.mkdirSync(/*turbopackIgnore: true*/ part, { recursive: true });
  const file = path.join(/*turbopackIgnore: true*/ part, "student-connect.db");
  db.prepare("vacuum into ?").run(file);
  const copy = new DatabaseSync(file, { readOnly: true }), before = readList(path.join(/*turbopackIgnore: true*/ into, addDays(day, -1)))?.files ?? {};
  const list: Manifest = { day, tables: counts(copy), files: {} };
  copy.close();
  list.files["student-connect.db"] = { size: fs.statSync(/*turbopackIgnore: true*/ file).size, time: 0, sha256: sha(file) };
  for (const folder of FOLDERS) {
    const from = path.join(/*turbopackIgnore: true*/ data, folder);
    if (!fs.existsSync(/*turbopackIgnore: true*/ from)) continue;
    fs.mkdirSync(path.join(/*turbopackIgnore: true*/ part, folder));
    for (const f of fs.readdirSync(/*turbopackIgnore: true*/ from, { withFileTypes: true })) if (f.isFile()) {
      const source = path.join(/*turbopackIgnore: true*/ from, f.name), key = `${folder}/${f.name}`, { size, mtimeMs: time } = fs.statSync(/*turbopackIgnore: true*/ source), old = before[key];
      // An uploaded file never changes, so on the same disk one more name for it is enough. It survives when the first name is deleted.
      try { fs.linkSync(/*turbopackIgnore: true*/ source, path.join(/*turbopackIgnore: true*/ part, folder, f.name)); } catch { fs.copyFileSync(/*turbopackIgnore: true*/ source, path.join(/*turbopackIgnore: true*/ part, folder, f.name)); }
      list.files[key] = { size, time, sha256: old?.size === size && old.time === time ? old.sha256 : sha(source) };
    }
  }
  fs.writeFileSync(path.join(/*turbopackIgnore: true*/ part, "list.json"), JSON.stringify(list, null, 1));
  fs.renameSync(/*turbopackIgnore: true*/ part, done);
  for (const f of fs.readdirSync(/*turbopackIgnore: true*/ into)) if (DAY.test(f) && f.slice(0, 10) <= addDays(day, -KEEP_DAYS)) fs.rmSync(path.join(/*turbopackIgnore: true*/ into, f), { recursive: true });
  return true;
}

/** What is wrong with a copy. Empty when every file is there, unchanged, and the database is whole. */
export function checkCopy(folder: string): string[] {
  const list = readList(folder), out: string[] = [];
  if (!list) return ["This folder has no list.json, so it is not a full copy."];
  for (const [name, f] of Object.entries(list.files)) {
    const file = path.join(/*turbopackIgnore: true*/ folder, name);
    if (!fs.existsSync(/*turbopackIgnore: true*/ file)) out.push(`Missing: ${name}`);
    else if (sha(file) !== f.sha256) out.push(`Changed: ${name}`);
  }
  if (out.length) return out;
  const db = new DatabaseSync(path.join(/*turbopackIgnore: true*/ folder, "student-connect.db"), { readOnly: true });
  try {
    const { integrity_check: whole } = db.prepare("pragma integrity_check").get() as { integrity_check: string };
    if (whole !== "ok") out.push(`The database is damaged: ${whole}`);
    if (db.prepare("pragma foreign_key_check").all().length) out.push("Some rows point to rows that are gone.");
    const now = counts(db);
    for (const t of new Set([...Object.keys(now), ...Object.keys(list.tables)])) if (now[t] !== list.tables[t]) out.push(`${t}: ${list.tables[t]} rows expected, ${now[t]} found.`);
    // An approved paper without its file would open nothing for students.
    for (const p of db.prepare("select file_name from papers where file_name is not null").all() as { file_name: string }[]) if (!list.files[`uploads/${p.file_name}`]) out.push(`A paper has no file: ${p.file_name}`);
  } finally { db.close(); }
  return out;
}

/** Puts a copy into an empty folder, checks it there, and returns what it holds. Never writes over anything. */
export function restore(copy: string, to: string): Manifest {
  const bad = checkCopy(copy);
  if (bad.length) throw new Error(`This copy is not good:\n${bad.join("\n")}`);
  if (fs.existsSync(/*turbopackIgnore: true*/ to) && fs.readdirSync(/*turbopackIgnore: true*/ to).length) throw new Error("Choose an empty folder. Nothing was changed.");
  fs.mkdirSync(/*turbopackIgnore: true*/ to, { recursive: true });
  fs.cpSync(/*turbopackIgnore: true*/ copy, to, { recursive: true });
  const after = checkCopy(to);
  if (after.length) throw new Error(`The restored folder is not good:\n${after.join("\n")}`);
  return readList(to)!;
}
