import { cookies } from "next/headers";

/** Light or dark, kept on the device and not in the account, because it depends on the screen. */
export const LOOKS = { auto: "Automatic", light: "Light", dark: "Dark" };
export type Look = keyof typeof LOOKS;
export const isLook = (x: unknown): x is Look => typeof x === "string" && Object.hasOwn(LOOKS, x);

export async function lookNow(): Promise<Look> {
  const kept = (await cookies()).get("look")?.value;
  return isLook(kept) ? kept : "auto";
}
