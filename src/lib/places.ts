import data from "./places.json";

// Towns of India from GeoNames, made by scripts/places.py. Loaded only on the server; the browser asks for a few at a time.
// The name we store is the label, and every label is different: "Kanpur", but "Hamirpur, Uttar Pradesh". So two people from the same town always hold the same words.

type Row = [label: string, state: string, district: string, also?: string[]];
/** `also` is another name that matched, such as "Allahabad" for Prayagraj. */
export type Place = { label: string; where: string; also: string };
const STATES = data.states as Record<string, string>, PLACES = data.places as Row[];
/** Letters and digits only, without accents, so "new-delhi" finds "New Delhi". Hindi is kept as it is. */
const key = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();

type Entry = { place: Place; name: string; names: string[]; area: string };
let index: Entry[] | undefined;
/** The biggest towns come first, as in the file. */
const entries = () => index ??= PLACES.map(([label, state, district, also = []]) => {
  const name = label.split(",")[0], area = [...new Set([district, STATES[state]])].filter(Boolean).join(", ");
  return { place: { label, where: area, also: "" }, name: key(name), names: [key(name), ...also.map(key), key(label)], area: key(area) };
});

/** Towns for what someone has typed so far. "ham himachal" and "allah" work too, and the name of a state alone lists its towns. */
export function findPlaces(text: string, limit = 8): Place[] {
  const q = key(text.slice(0, 60)), first = q.split(" ")[0];
  if (q.length < 2) return [];
  const rank = (e: Entry) => {
    if (e.names.includes(q)) return 0;
    if (e.names.some(n => n.startsWith(q))) return 1;
    const rest = q.slice(first.length).trim().split(" ").filter(Boolean);
    if (rest.length && e.name.startsWith(first) && rest.every(w => ` ${e.name} ${e.area}`.includes(` ${w}`))) return 2;
    return q.length > 3 && ` ${e.area}`.includes(` ${q}`) ? 3 : 9;
  };
  const hits = entries().map((e, at) => ({ e, at, r: rank(e) })).filter(h => h.r < 9).sort((a, b) => a.r - b.r || a.at - b.at).slice(0, limit);
  return hits.map(({ e }) => {
    const [, , , also] = PLACES[entries().indexOf(e)];
    return { ...e.place, also: e.name.startsWith(first) ? "" : also?.find(a => key(a).startsWith(q)) ?? "" };
  });
}

/**
 * The stored name for what someone wrote: "kanpur" and "Cawnpore" become one town. A village, a town abroad and a name that fits
 * more than one town stay as they were written, so nothing is guessed.
 */
export function placeName(text: string): string {
  const typed = text.replace(/\s+/g, " ").trim(), q = key(typed), same = entries().filter(e => e.names.includes(q));
  const exact = same.filter(e => key(e.place.label) === q);
  return (exact.length === 1 ? exact[0] : same.length === 1 ? same[0] : null)?.place.label ?? typed;
}
export const PLACES_FROM = `${data.source}, ${data.day}`;
