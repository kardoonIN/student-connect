import { timeline } from "./timeline";
import { visibleNotices } from "./home";
import { expect, it, vi } from "vitest";
import { openDb, one, run } from "./db";
import { loadViewer } from "./permissions";
import { canMoveUp } from "./people";
import { semesterNow } from "./study";
import { sessionStart } from "./format";
import { SESSION } from "./book";

vi.mock("@/college/college", async importOriginal => {
  const original = await importOriginal<typeof import("@/college/college")>();
  return { ...original, COLLEGE: { ...original.COLLEGE, academicStartMonth: 8 } };
});

it("uses an August year boundary for notices, promotion, papers and club plans", () => {
  const db = openDb(":memory:");
  try {
    run(db, "update users set created_at = '2026-09-01' where name = 'Riya Sharma'");
    const v = loadViewer(db, one<{ id: number }>(db, "select id from users where name = 'Riya Sharma'")!.id)!;
    expect(sessionStart("2027-07-31")).toBe("2026-08-01");
    expect(sessionStart("2027-08-01")).toBe("2027-08-01");
    expect(canMoveUp(db, v, "2027-07-31")).toBe(false);
    expect(canMoveUp(db, v, "2027-08-01")).toBe(true);
    expect(["2027-07-31", "2027-08-01", "2028-01-31", "2028-02-01"].map(day => semesterNow(v, day))).toEqual([4, 3, 3, 4]);
    expect(SESSION).toEqual([8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7]);
  } finally {
    db.close();
  }
});

it("changes class notices at midnight IST even while the database is on the previous UTC date", () => {
  const db = openDb(":memory:");
  vi.useFakeTimers({ now: new Date("2027-07-31T18:31:00Z"), toFake: ["Date"] });
  try {
    const v = loadViewer(db, one<{ id: number }>(db, "select id from users where name = 'Riya Sharma'")!.id)!;
    run(db, "delete from notices");
    for (const [title, time] of [["Previous class", "18:29:59"], ["New class", "18:30:00"]]) {
      run(db, "insert into notices (title, body, audience, created_by, created_at) values (?, 'sample', 'class:CSE:2', ?, ?)", title, one<{ id: number }>(db, "select id from users where name = 'Dev Mishra'")!.id, `2027-07-31 ${time}`);
    }
    expect(visibleNotices(db, v).map(n => n.title)).toEqual(["New class"]);
    expect(timeline(db, v, "class").items.map(i => i.notice?.title)).toEqual(["New class"]);
  } finally {
    vi.useRealTimers();
    db.close();
  }
});
