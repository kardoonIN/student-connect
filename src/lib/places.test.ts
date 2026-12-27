import { expect, it } from "vitest";
import { findPlaces, placeName } from "./places";
import data from "./places.json";

const labels = (q: string) => findPlaces(q).map(p => p.label);
it("finds a town by its start, an older name, Hindi, or with its state", () => {
  expect(labels("kanp")[0]).toBe("Kanpur");
  expect(findPlaces("allahabad")[0]).toMatchObject({ label: "Prayagraj", also: "Allahabad" });
  expect(labels("लखनऊ")[0]).toBe("Lucknow");
  expect(labels("ham himachal")).toContain("Hamirpur, Himachal Pradesh");
  expect(labels("ham himachal")).not.toContain("Hamirpur, Uttar Pradesh");
  expect(findPlaces("sikkim").every(p => p.where.includes("Sikkim"))).toBe(true);
  expect([labels("k"), labels(""), labels("%%"), labels("zzzz")]).toEqual([[], [], [], []]);
});
it("keeps towns with the same name apart, and never guesses", () => {
  expect(labels("hamirpur").slice(0, 2).sort()).toEqual(["Hamirpur, Himachal Pradesh", "Hamirpur, Uttar Pradesh"]);
  expect(placeName("hamirpur")).toBe("hamirpur"); // Two towns, so the words stay.
  expect(placeName("hamirpur,  uttar pradesh")).toBe("Hamirpur, Uttar Pradesh");
  expect([placeName("  KANPUR "), placeName("Allahabad"), placeName("Bangalore")]).toEqual(["Kanpur", "Prayagraj", "Bengaluru"]);
  expect([placeName("Kathmandu"), placeName("Chhota Gaon"), placeName("")]).toEqual(["Kathmandu", "Chhota Gaon", ""]);
});
it("covers every state and union territory, and no label comes twice", () => {
  const all = data.places as [string, string, string][];
  expect(new Set(all.map(p => p[1])).size).toBe(36);
  expect(Object.keys(data.states)).toHaveLength(36);
  expect(new Set(all.map(p => p[0].toLowerCase())).size).toBe(all.length);
});
