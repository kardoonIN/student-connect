import { COLLEGE } from "../college/college";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, one, run, type DB } from "./db";
import { isCouncil, type Viewer } from "./permissions";

// The college's halls and every way people write them. The council keeps the list, because no official one is published.

/** `also` holds the other names, such as "LH 2". */
export type Hall = { id: number; name: string; also: string[]; building: string; access: string };
export const canKeepHalls = isCouncil;
const FILLER = new Set([...`${COLLEGE.name} ${COLLEGE.city}`.toLowerCase().split(/\s+/), "the", "campus", "college", "in", "at", "of", "near"]);
/** The words that tell a hall from another. "Hall-1" and "hall 1" are the same. */
export const words = (venue: string) => new Set((venue.toLowerCase().match(/[\p{L}\p{M}]+|\p{N}+/gu) ?? []).filter(w => !FILLER.has(w)));

export const halls = (db: DB): Hall[] => all<Omit<Hall, "also"> & { also: string }>(db, "select id, name, also, building, access from halls where retired = 0 order by name collate nocase").map(h => ({ ...h, also: JSON.parse(h.also) }));

const numbers = (w: Set<string>) => [...w].filter(x => /\d/.test(x)).sort().join();
/** The hall that this text means, or undefined when the list has none or two could fit. The numbers must be the same, so "Hall 12" is never "Hall 1". */
export function hallOf(list: Hall[], venue: string): Hall | undefined {
  const said = words(venue), hits = list.flatMap(hall => [hall.name, ...hall.also].map(n => ({ hall, w: words(n) }))).filter(({ w }) => w.size && [...w].every(x => said.has(x)) && numbers(w) === numbers(said));
  const most = Math.max(0, ...hits.map(h => h.w.size)), best = new Set(hits.filter(h => h.w.size === most).map(h => h.hall));
  return best.size === 1 ? [...best][0] : undefined;
}

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).default("");
const Form = z.object({
  id: z.coerce.number().int().optional(), name: z.string("Write the name of the hall.").trim().min(2, "Write the name of the hall.").max(80, "Keep the name under 80 characters."),
  also: text(300).transform(s => [...new Set(s.split(/[,\n]/).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean))]), building: text(80), access: text(200),
});
export function saveHall(db: DB, v: Viewer, input: FormData | Record<string, unknown>): string {
  allow(canKeepHalls(v), "Only the council keeps the list of halls.");
  const { id, ...d } = parse(Form, input), same = (a: string, b: string) => { const [x, y] = [words(a), words(b)]; return x.size === y.size && [...x].every(w => y.has(w)); };
  allow(!id || !!one(db, "select 1 from halls where id = ? and retired = 0", id), "This hall is no longer in the list.");
  for (const n of [d.name, ...d.also]) {
    allow(words(n).size > 0, `“${n}” is too general. Write a name that only this hall has.`);
    const other = halls(db).find(h => h.id !== id && [h.name, ...h.also].some(x => same(x, n)));
    if (other) throw new UserError(`“${n}” already means ${other.name}.`);
  }
  const also = JSON.stringify(d.also.filter(a => !same(a, d.name)));
  if (id) run(db, "update halls set name = ?, also = ?, building = ?, access = ? where id = ?", d.name, also, d.building, d.access, id);
  else run(db, "insert into halls (name, also, building, access, added_by) values (?, ?, ?, ?, ?)", d.name, also, d.building, d.access, v.user.id);
  audit(db, v.user.id, id ? "Changed hall" : "Added hall", d.name, d.also.join(", "));
  return id ? "Saved." : `${d.name} is in the list.`;
}
/** Past events keep the words they were posted with. */
export function retireHall(db: DB, v: Viewer, id: number): string {
  allow(canKeepHalls(v), "Only the council keeps the list of halls.");
  const h = halls(db).find(x => x.id === id);
  if (!h) throw new UserError("This hall is no longer in the list.");
  run(db, "update halls set retired = 1 where id = ?", id);
  audit(db, v.user.id, "Took hall off the list", h.name);
  return `${h.name} is off the list.`;
}
