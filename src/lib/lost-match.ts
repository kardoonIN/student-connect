import type { DB } from "./db";
import { listings, type ListingRow } from "./listings";
import type { Viewer } from "./permissions";

// Puts a lost thing and a found thing together by their words. It only says "maybe": the two people check with each other.

/** Different names for one thing. */
const SAME = [["phone", "mobile", "smartphone", "iphone"], ["earphones", "earphone", "earbuds", "earbud", "airpods", "headphones", "headphone", "headset", "buds"], ["wallet", "purse"], ["bag", "backpack", "bagpack", "rucksack"], ["bottle", "flask", "sipper"],
  ["glasses", "specs", "spectacles", "sunglasses", "goggles"], ["key", "keys", "keychain", "keyring"], ["calculator", "calc", "calci"], ["charger", "adapter", "adaptor"], ["pendrive", "usb"], ["watch", "smartwatch"], ["idcard", "identity"], ["jacket", "hoodie", "sweater", "sweatshirt"], ["umbrella", "chhata"], ["notebook", "copy", "register"], ["coat", "labcoat", "apron"]];
const ONE = new Map(SAME.flatMap(group => group.map(w => [w, group[0]])));
/** They tell little on their own: a black bottle is not a black bag. */
const WEAK = new Set("a an the my our your his her its of in on at to for from with and or is was i it this that some one two lost found missing left near new old small big sample black white blue red green grey gray brown yellow pink orange purple silver golden gold dark light colour color thing things item please help".split(" "));

export function lostWords(text: string): Set<string> {
  const plain = text.toLowerCase().replace(/\bid[\s-]*cards?\b|\bidentity card\b/g, "idcard").replace(/\blab[\s-]*coat\b/g, "labcoat").replace(/\bpen[\s-]*drive\b/g, "pendrive");
  return new Set((plain.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(w => ONE.get(w) ?? ONE.get(w.replace(/s$/, "")) ?? (w.length > 4 ? w.replace(/s$/, "") : w)));
}
type Words = Pick<ListingRow, "title" | "about" | "place">;
/** How well two posts fit. 0 when what they are is different. Colour, place and other details only decide which one comes first. */
export function fit(a: Words, b: Words): number {
  const [x, y] = [a, b].map(p => lostWords(p.title)), thing = [...x].filter(w => !WEAK.has(w) && y.has(w)).length;
  if (!thing) return 0;
  const [p, q] = [a, b].map(t => lostWords(`${t.title} ${t.about} ${t.place}`));
  return thing * 10 + [...p].filter(w => q.has(w)).length;
}
/** Open posts of the other side that could be the same thing, best first. Only what this person may see, and never their own. */
export function lostMatches(db: DB, v: Viewer, l: Pick<ListingRow, "kind"> & Words, limit = 5): ListingRow[] {
  if (l.kind !== "lost" && l.kind !== "found") return [];
  return listings(db, v, { kinds: [l.kind === "lost" ? "found" : "lost"], limit: 300 }).filter(o => !o.mine).map(o => ({ o, n: fit(l, o) })).filter(m => m.n).sort((a, b) => b.n - a.n).slice(0, limit).map(m => m.o);
}
