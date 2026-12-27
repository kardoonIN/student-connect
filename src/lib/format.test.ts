import { expect, test } from "vitest";
import { dateSpan, postedOn } from "./format";

test("a post of the last week says how long ago, an older one its date", () => {
  expect(postedOn("2026-12-26", "2026-12-26")).toBe("Today");
  expect(postedOn("2026-12-25T18:00", "2026-12-26")).toBe("Yesterday");
  expect(postedOn("2026-12-20", "2026-12-26")).toBe("6 days ago");
  expect(postedOn("2026-12-19", "2026-12-26")).toBe("19 December 2026");
});
test("the dates of a fest name a month only once", () => {
  expect(dateSpan("2026-12-25", "2026-12-27")).toBe("25 to 27 December 2026");
  expect(dateSpan("2027-02-28", "2027-03-02")).toBe("28 February 2027 to 2 March 2027");
  expect(dateSpan("2027-02-28", "2027-02-28")).toBe("28 February 2027");
});
