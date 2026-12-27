import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  return salt.toString("hex") + ":" + scryptSync(password, salt, 64).toString("hex");
}
export function checkPassword(password: string, stored: string | null | undefined) {
  // Hash even when there is no account, so timing does not reveal which emails exist.
  const [salt, hash] = (stored ?? `${"00".repeat(16)}:${"00".repeat(64)}`).split(":");
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, "hex"), 64), Buffer.from(hash, "hex")) && !!stored;
}
