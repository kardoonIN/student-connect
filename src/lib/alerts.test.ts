import { beforeEach, describe, expect, it } from "vitest";
import { alerts, isMuted, markAlertsRead, muteChat, saveWants, tidyAlerts, unreadAlerts } from "./alerts";
import { all, notify, one, openDb, run, type DB } from "./db";
import { devices, deviceName, signOutDevice } from "./devices";
import { setExam } from "./exam";
import { loadViewer } from "./permissions";
import { showAt } from "./topics";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!, [A, B] = ["Riya Sharma", "Arjun Verma"];
const f = (o: Record<string, string | number | (string | number)[]>) => { const d = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) d.append(k, String(x)); return d; };
const texts = (name: string, old = false) => alerts(db, who(name), old).map(a => a.text);
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from notifications"); });

describe("alerts", () => {
  it("can be read, put away, brought back and kept for tomorrow, only by their owner", () => {
    for (const t of ["one", "two", "three"]) notify(db, who(A).user.id, t);
    const [three, two, one_] = alerts(db, who(A)).map(a => a.id); expect(unreadAlerts(db, who(A))).toBe(3);
    markAlertsRead(db, who(B), [three]); expect(unreadAlerts(db, who(A))).toBe(3); expect(() => tidyAlerts(db, who(B), f({ id: three, do: "archive" }))).toThrow(/no longer/);
    markAlertsRead(db, who(A), [three]); expect(unreadAlerts(db, who(A))).toBe(2);
    tidyAlerts(db, who(A), f({ id: [two, three], do: "archive" })); expect(texts(A)).toEqual(["one"]); expect(texts(A, true)).toEqual(["three", "two"]);
    tidyAlerts(db, who(A), f({ id: two, do: "back" })); expect(texts(A)).toEqual(["two", "one"]);
    tidyAlerts(db, who(A), f({ id: one_, do: "later" })); expect(texts(A)).toEqual(["two"]);
    run(db, "update notifications set show_at = datetime('now', '-1 minute') where id = ?", one_); expect(texts(A).sort()).toEqual(["one", "two"]); expect(unreadAlerts(db, who(A))).toBe(1);
    expect(() => tidyAlerts(db, who(A), f({ do: "archive" }))).toThrow(/at least one/);
  });
  it("news follows the person's choice, and answers always come", () => {
    const all_ = (how: string) => f({ clubs: how, notices: how, papers: how }), id = who(A).user.id;
    saveWants(db, who(A), all_("off")); notify(db, id, "news", "/", "clubs"); notify(db, id, "answer"); expect(texts(A)).toEqual(["answer"]);
    saveWants(db, who(A), all_("daily")); notify(db, id, "tonight", "/", "clubs"); expect(texts(A)).toEqual(["answer"]);
    saveWants(db, who(A), all_("now")); expect(texts(A)).toContain("tonight"); expect(() => saveWants(db, who(A), all_("weekly"))).toThrow();
  });
  it("news waits until the tests are over, and comes when exam mode is turned off early", () => {
    setExam(db, who(A), { set: "on", days: "7" }); notify(db, who(A).user.id, "news", "/", "notices"); notify(db, who(A).user.id, "answer"); expect(texts(A)).toEqual(["answer"]);
    setExam(db, who(A), { set: "off" }); expect(texts(A)).toContain("news");
  });
  it("knows six in the evening and eight in the morning in India", () => {
    const at = (iso: string, u: object) => showAt({ alerts: '{"clubs":"daily"}', exam_until: "", ...u }, "clubs", new Date(iso));
    expect(at("2027-01-05T12:00:00Z", {})).toBe("2027-01-05 12:30:00"); expect(at("2027-01-05T12:45:00Z", {})).toBe("2027-01-06 12:30:00"); expect(at("2027-01-05T19:00:00Z", {})).toBe("2027-01-06 12:30:00");
    expect(at("2027-01-05T12:00:00Z", { exam_until: "2027-01-09" })).toBe("2027-01-10 02:30:00"); expect(at("2027-01-05T12:00:00Z", { alerts: "" })).toBeNull();
  });
  it("a quiet chat is quiet only for the person who asked", () => {
    const c = one<{ id: number }>(db, "select id from channels limit 1")!.id;
    muteChat(db, who(A), c, true); muteChat(db, who(A), c, true); expect([isMuted(db, who(A).user.id, c), isMuted(db, who(B).user.id, c)]).toEqual([true, false]);
    muteChat(db, who(A), c, false); expect(isMuted(db, who(A).user.id, c)).toBe(false);
  });
});

it("shows only my own devices, without their secret, and signs out one or all others", () => {
  const add = (token: string, name: string) => run(db, "insert into sessions (token, user_id, expires_at, device) values (?, ?, datetime('now', '+1 day'), 'Chrome on Android')", token, who(name).user.id);
  add("mine", A); add("tablet", A); add("lab", A); add("theirs", B);
  const list = devices(db, who(A), "mine"); expect(list).toHaveLength(3); expect(list[0].here).toBe(1); expect(JSON.stringify(list)).not.toMatch(/mine|tablet|lab/);
  const other = devices(db, who(B), "theirs")[0].id; expect(() => signOutDevice(db, who(A), "mine", String(other))).toThrow(/no longer/); expect(() => signOutDevice(db, who(A), "mine", String(list[0].id))).toThrow(/no longer/);
  signOutDevice(db, who(A), "mine", String(list[1].id)); signOutDevice(db, who(A), "mine", "others");
  expect(all<{ token: string }>(db, "select token from sessions order by token").map(s => s.token)).toEqual(["mine", "theirs"]);
  expect(deviceName("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/140 Safari/537 Edg/140")).toBe("Edge on Windows"); expect(deviceName(null)).toBe("A browser");
});
