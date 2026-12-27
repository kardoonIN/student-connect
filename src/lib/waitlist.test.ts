import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { myActivity } from "./activity";
import { all, one, openDb, run, type DB } from "./db";
import { cancelEvent, createEvent, getEvent, placesLeft, toggleGoing } from "./events";
import { addDays, todayIST } from "./format";
import { todos } from "./home";
import { moveQueues } from "./jobs";
import { eraseAccount } from "./people";
import { loadViewer } from "./permissions";
import { joinQueue, leaveQueue, myWait, waitingCount } from "./waitlist";

let db: DB, id: number;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const [A, B, C] = ["Riya Sharma", "Arjun Verma", "Karan Singh"], day = addDays(todayIST(), 3);
const event = (over = {}) => ({ club: "robotics", title: "Drone demo", about: "We fly three drones.", venue: "Main ground", day, from: "17:00", to: "19:00", anyway: "1", places: "1", ...over });
const going = () => all<{ name: string }>(db, "select u.name from rsvps r join users u on u.id = r.user_id where r.event_id = ?", id).map(u => u.name);
const told = (name: string, like: string) => all(db, "select 1 from notifications where user_id = ? and text like ?", who(name).user.id, like).length;
const later = (hours: number) => vi.setSystemTime(Date.now() + hours * 3600_000);
beforeEach(() => {
  // The real time, because SQL reads the real clock too.
  vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
  db = openDb(":memory:"); id = createEvent(db, who("Dev Mishra"), event()); run(db, "update events set status = 'approved' where id = ?", id);
  toggleGoing(db, who(A), id, true);
});
afterEach(() => { vi.useRealTimers(); });

it("only opens when the event is full, once per person, and only for confirmed people", () => {
  expect(() => toggleGoing(db, who(B), id, true)).toThrow();
  joinQueue(db, who(B), id); expect(() => joinQueue(db, who(B), id)).toThrow(/already on/); expect(() => joinQueue(db, who(A), id)).toThrow(/already going/);
  run(db, "update users set verified = 0 where name = ?", C); expect(() => joinQueue(db, who(C), id)).toThrow(/confirm/);
  const open = createEvent(db, who("Dev Mishra"), event({ places: "5", title: "Other" })); run(db, "update events set status = 'approved' where id = ?", open);
  expect(() => joinQueue(db, who(B), open)).toThrow(/free place/); expect(() => leaveQueue(db, who(C), id)).toThrow(/not on/);
});

it("gives a free place to the person who waited longest, and nobody can jump in", () => {
  joinQueue(db, who(B), id); joinQueue(db, who(C), id); expect(myWait(db, who(C), id)!.ahead).toBe(1);
  toggleGoing(db, who(A), id, false);
  expect(myWait(db, who(B), id)!.offered_until).toBeTruthy(); expect(myWait(db, who(C), id)!.offered_until).toBeNull();
  expect(told(B, "A place is free%")).toBe(1); expect(told(C, "A place is free%")).toBe(0);
  expect(todos(db, who(B)).some(t => t.href === `/events/${id}`)).toBe(true); expect(myActivity(db, who(B)).find(a => a.key === `w${id}`)!.turn).toBe("me"); expect(myActivity(db, who(C)).find(a => a.key === `w${id}`)!.turn).toBe("them");
  expect(placesLeft(getEvent(db, id, null)!)).toBe(0);
  for (const n of [A, C]) expect(() => toggleGoing(db, who(n), id, true)).toThrow();
  toggleGoing(db, who(B), id, true); expect(going()).toEqual([B]); expect(waitingCount(db, id)).toBe(1);
});

it("asks the next person when nobody answers in 12 hours, or at once after a no", () => {
  joinQueue(db, who(B), id); joinQueue(db, who(C), id); toggleGoing(db, who(A), id, false);
  later(13); expect(() => toggleGoing(db, who(B), id, true)).toThrow(); moveQueues(db); moveQueues(db);
  expect(myWait(db, who(B), id)).toBeUndefined(); expect(told(B, "Your place at%went to the next person%")).toBe(1); expect(told(C, "A place is free%")).toBe(1);
  joinQueue(db, who(B), id); leaveQueue(db, who(C), id); expect(myWait(db, who(B), id)!.offered_until).toBeTruthy();
});

it("moves when more places open, and ends with the event or the account", () => {
  joinQueue(db, who(B), id); joinQueue(db, who(C), id);
  run(db, "update events set places = 2 where id = ?", id); moveQueues(db); expect(myWait(db, who(B), id)!.offered_until).toBeTruthy(); expect(myWait(db, who(C), id)!.offered_until).toBeNull();
  eraseAccount(db, who(B).user.id); moveQueues(db); expect(myWait(db, who(C), id)!.offered_until).toBeTruthy();
  cancelEvent(db, who("Dev Mishra"), id); expect(waitingCount(db, id)).toBe(0); expect(told(C, "Cancelled:%")).toBe(1);
});
