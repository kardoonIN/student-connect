import { afterEach, expect, it, vi } from "vitest";
import { all, one, openDb } from "./db";

afterEach(() => { vi.useRealTimers(); });

it("keeps sample events and deadlines ahead of the day a fresh database opens in IST", () => {
  // 31 December in India, while it is still 30 December in UTC.
  vi.useFakeTimers({ now: new Date("2029-12-30T19:00:00Z"), toFake: ["Date"] });
  const db = openDb(":memory:");
  try {
    expect.soft(all(db, "select starts_at, ends_at from events where title in (?, ?) order by starts_at",
      "[Sample] Winter open mic", "[Sample] Line follower workshop")).toEqual([
      { starts_at: "2030-01-01T17:30", ends_at: "2030-01-01T19:30" },
      { starts_at: "2030-01-13T14:00", ends_at: "2030-01-13T17:00" },
    ]);
    expect.soft(all(db, "select closes_on from teams where title in (?, ?) order by closes_on",
      "[Sample] Two people for a hackathon", "[Sample] Morning cricket, need a bowler")).toEqual([
      { closes_on: "2030-01-24" }, { closes_on: "2030-02-04" },
    ]);
    expect.soft(one<{ body: string }>(db, "select body from notices where title like '%club interest form'")?.body)
      .toContain("9 January 2030");
  } finally {
    db.close();
  }
});
