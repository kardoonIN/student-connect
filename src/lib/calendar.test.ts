import { expect, test } from "vitest";
import { fromWheels, nextFive, realDay, toWheels, within } from "./calendar";

test("a day that does not exist becomes the last one of its month", () => {
  expect(realDay("2027-02-31")).toBe("2027-02-28");
  expect(realDay("2028-02-31")).toBe("2028-02-29");
  expect(realDay("2026-04-31")).toBe("2026-04-30");
  expect(realDay("2026-12-31")).toBe("2026-12-31");
});
test("a day outside the limits becomes the nearest allowed one", () => {
  expect(within("2026-12-01", "2026-12-26")).toBe("2026-12-26");
  expect(within("2027-12-01", "2026-12-26", "2027-06-01")).toBe("2027-06-01");
  expect(within("2026-12-27")).toBe("2026-12-27");
});
test("every minute of the day survives the wheels", () => {
  for (let t = 0; t < 1440; t++) { const s = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; expect(fromWheels(toWheels(s))).toBe(s); }
  expect(toWheels("00:05")).toEqual({ hour: 0, minute: 5, pm: 0 });
  expect(toWheels("12:00")).toEqual({ hour: 0, minute: 0, pm: 1 });
});
test("an empty time starts at the next five minutes and never runs into tomorrow", () => {
  expect(nextFive("17:32")).toBe("17:35");
  expect(nextFive("17:35")).toBe("17:35");
  expect(nextFive("09:58")).toBe("10:00");
  expect(nextFive("23:58")).toBe("23:55");
});
