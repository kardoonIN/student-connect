// Brings back a daily copy into a new, empty folder. It never touches the folder the app uses.
// node scripts/restore.mts data/auto-backup/2026-12-27 ../restored
// Then start the app with SC_DATA_DIR=<that folder>. Without the second folder it only checks the copy.
import path from "node:path";
import { checkCopy, restore } from "../src/lib/backup.ts";

const [copy, to] = process.argv.slice(2);
if (!copy) { console.log("Say which copy: node scripts/restore.mts <copy> [empty folder]"); process.exit(2); }
try {
  if (!to) {
    const bad = checkCopy(copy);
    console.log(bad.length ? bad.join("\n") : "This copy is complete.");
    process.exit(bad.length ? 1 : 0);
  }
  const list = restore(copy, to), rows = Object.values(list.tables).reduce((a, b) => a + b, 0);
  console.log(`Restored the copy of ${list.day}: ${rows} rows and ${Object.keys(list.files).length - 1} uploaded files.\nStart the app with SC_DATA_DIR=${path.resolve(to)}`);
} catch (e) { console.error((e as Error).message); process.exit(1); }
