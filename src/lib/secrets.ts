import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Locks the few things that must be read again later, such as the key of an authenticator app. Passwords and codes are hashed instead.
// The keys never live beside the database, so a copied database or backup opens nothing.

const SHAPE = /^\d+:[0-9a-f]{64}(,\d+:[0-9a-f]{64})*$/;
export const goodKeys = (text: string | undefined) => !!text && SHAPE.test(text);

/** On a development PC the key is made once, in a folder that git ignores. A public server gets its keys from its own settings. */
function localKeys(): string {
  const file = process.env.SC_KEY_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".keys", "local.key");
  if (!fs.existsSync(/*turbopackIgnore: true*/ file)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
    // "wx" never writes over a key that another process has just made.
    try { fs.writeFileSync(/*turbopackIgnore: true*/ file, `1:${randomBytes(32).toString("hex")}`, { flag: "wx", mode: 0o600 }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
  }
  return fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
}
/** "2:<64 hex letters>,1:<64 hex letters>". The first one locks, and all of them open. */
function ring(): [id: string, key: Buffer][] {
  const text = process.env.SC_SECRET_KEYS ?? localKeys();
  if (!goodKeys(text)) throw new Error("SC_SECRET_KEYS is not in the right form.");
  return text.split(",").map(k => { const [id, hex] = k.split(":"); return [id, Buffer.from(hex, "hex")]; });
}

/** `about` ties the text to one place, such as "two-step:7". Moved to another person's row, it does not open. */
export function lock(text: string, about: string): string {
  const [id, key] = ring()[0], iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(about));
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return ["v1", id, ...[iv, c.getAuthTag(), data].map(b => b.toString("base64url"))].join(".");
}
/** The text again, or null when the key is gone or something was changed. */
export function unlock(locked: string, about: string): string | null {
  const [v, id, ...rest] = locked.split("."), key = ring().find(k => k[0] === id)?.[1];
  if (v !== "v1" || !key || rest.length !== 3) return null;
  try {
    const [iv, tag, data] = rest.map(p => Buffer.from(p, "base64url")), d = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 }).setAAD(Buffer.from(about)).setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch { return null; }
}
/** Locked with an older key. */
export const isOldLock = (locked: string) => locked.split(".")[1] !== ring()[0][0];
