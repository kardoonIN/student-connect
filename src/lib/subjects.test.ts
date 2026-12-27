import { expect, it } from "vitest";
import { EXAM_TYPES, PROGRAMMES } from "./options";
import { SUBJECTS } from "../college/subjects";

it("programme ids and short names are unique", () => {
  for (const key of ["id", "short"] as const) expect(new Set(PROGRAMMES.map(p => p[key])).size).toBe(PROGRAMMES.length);
  expect(Object.keys(SUBJECTS).sort()).toEqual(PROGRAMMES.map(p => p.id).sort());
});

it.each(PROGRAMMES)("$short has subjects in every semester of its course and no other", ({ id, years }) => {
  expect(Object.keys(SUBJECTS[id]).map(Number)).toEqual(Array.from({ length: years * 2 }, (_, i) => i + 1));
  for (const list of Object.values(SUBJECTS[id])) {
    const names = list!.map(s => s.name.toLowerCase());
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter(n => !n || n !== n.trim())).toEqual([]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  }
});

it("exam names", () => {
  expect(EXAM_TYPES).toEqual(["CT1", "CT2", "Makeup CT", "End semester"]);
});
