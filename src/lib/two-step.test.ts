import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { todos } from "./home";
import { deleteAccount, eraseAccount, exportData } from "./people";
import { isAdmin, isCouncil, loadViewer } from "./permissions";
import { applyReset, createReset } from "./reset";
import { isOn, openStep, sessionViewer } from "./sessions";
import { clearFor, codeAt, finishSetUp, keyText, passStep, setUpKey, sparesLeft, startSetUp, turnOff } from "./two-step";

let db: DB;
const GS = "Aditi Rao", id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id, who = (name: string) => loadViewer(db, id(name))!;
/** Signs in with the password only. */
const signIn = (name: string, key: string) => { run(db, "insert into sessions (token, user_id, expires_at) values (?, ?, datetime('now', '+1 day'))", key, id(name)); return key; };
const mailed = () => one<{ body: string }>(db, "select body from outbox order by id desc limit 1")!.body.match(/\d{6}/)![0];
const now = (secret: string, shift = 0) => codeAt(secret, Math.floor(Date.now() / 30_000) + shift);
const wrong = (secret: string) => ["000000", "111111", "222222", "333333"].find(c => ![-1, 0, 1].some(n => now(secret, n) === c))!;
/** Sets it up on a device and returns the key and the spare codes. */
function setUp(name = GS, key = signIn(name, "own-phone")) {
  startSetUp(db, sessionViewer(db, key)!, key);
  const secret = setUpKey(db, sessionViewer(db, key)!, key)!, r = finishSetUp(db, sessionViewer(db, key)!, key, { app: now(secret), email: mailed() });
  expect(r?.error).toBeUndefined();
  return { secret, spares: r!.ok!.split("\n") };
}
beforeEach(() => { vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); db = openDb(":memory:"); });
afterEach(() => { vi.useRealTimers(); });
const later = (seconds = 60) => vi.setSystemTime(Date.now() + seconds * 1000);

it("makes the same codes as every authenticator app (RFC 6238 and RFC 4648)", () => {
  const secret = Buffer.from("12345678901234567890").toString("hex");
  for (const [time, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]] as const) expect(codeAt(secret, Math.floor(time / 30))).toBe(code);
  expect(keyText(secret)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
});
it("a password alone gives a council member no council powers, only the way to set the step up", () => {
  for (const name of [GS, "Platform Admin"]) {
    const v = sessionViewer(db, signIn(name, name))!;
    expect(isCouncil(who(name))).toBe(true);
    expect([isCouncil(v), isAdmin(v), v.locked]).toEqual([false, false, true]);
    expect(todos(db, v)[0].href).toBe("/two-step");
    const f = new FormData(); f.set("confirm", "DELETE");
    expect(() => deleteAccount(db, v, f)).toThrow(/two-step/);
  }
  expect(sessionViewer(db, signIn("Arjun Verma", "a"))!.locked).toBeUndefined();
});
it("setting it up needs the email and the app, opens the powers here, and signs out other devices", () => {
  signIn(GS, "thief");
  const { secret, spares } = setUp();
  expect(isCouncil(sessionViewer(db, "own-phone"))).toBe(true);
  expect(sessionViewer(db, "thief")).toBeNull();
  expect(spares).toHaveLength(8);
  expect(JSON.stringify(all(db, "select * from spare_codes"))).not.toContain(spares[0].replace("-", ""));
  expect(JSON.stringify(exportData(db, who(GS)))).not.toContain(secret);
});
it("a thief with the password can't finish it without the email, and never sees a key that the owner started", () => {
  signIn(GS, "own"); signIn(GS, "thief");
  startSetUp(db, sessionViewer(db, "own")!, "own");
  const v = sessionViewer(db, "thief")!, secret = setUpKey(db, v, "own")!;
  expect(setUpKey(db, v, "thief")).toBeNull();
  expect(finishSetUp(db, v, "thief", { app: now(secret), email: mailed() })?.error).toMatch(/first step/);
  const bad = mailed() === "123456" ? "654321" : "123456";
  for (let i = 0; i < 5; i++) expect(finishSetUp(db, v, "own", { app: now(secret), email: bad })?.error).toMatch(/email/);
  expect(finishSetUp(db, v, "own", { app: now(secret), email: mailed() })?.error).toMatch(/Too many/);
  expect(isOn(db, id(GS))).toBe(false);
});
it("people without a council post are refused", () => {
  for (const name of ["Arjun Verma", "Karan Singh", "Dev Mishra"]) expect(() => startSetUp(db, who(name), "x"), name).toThrow(/council post/);
});
it("after that a new sign-in is nobody until the code is right, and each code works once", () => {
  const { secret } = setUp(); later();
  signIn(GS, "new");
  expect([sessionViewer(db, "new"), openStep(db, "new")]).toEqual([null, id(GS)]);
  expect(passStep(db, "new", { code: wrong(secret) })?.error).toMatch(/not right/);
  expect(sessionViewer(db, "new")).toBeNull();
  const code = now(secret);
  expect(passStep(db, "new", { code: `${code.slice(0, 3)} ${code.slice(3)}` })?.ok).toBeTruthy();
  expect(isCouncil(sessionViewer(db, "new"))).toBe(true);
  signIn(GS, "copied");
  expect(passStep(db, "copied", { code })?.error).toBeTruthy();
  expect(passStep(db, "nobody", { code })?.error).toMatch(/password first/);
});
it("five wrong tries close it for 15 minutes, on every device", () => {
  const { secret, spares } = setUp(); later();
  signIn(GS, "new"); signIn(GS, "other");
  for (let i = 0; i < 5; i++) passStep(db, "new", { code: wrong(secret) });
  expect(passStep(db, "other", { code: now(secret) })?.error).toMatch(/15 minutes/);
  expect(passStep(db, "other", { code: spares[0] })?.error).toMatch(/15 minutes/);
  run(db, "update two_steps set wait_until = datetime('now', '-1 second')");
  expect(passStep(db, "other", { code: now(secret) })?.ok).toBeTruthy();
});
it("a spare code works once and the person is told", () => {
  const { spares } = setUp();
  signIn(GS, "new"); signIn(GS, "again");
  expect(passStep(db, "new", { code: spares[2].toLowerCase() })?.ok).toBeTruthy();
  expect(passStep(db, "again", { code: spares[2] })?.error).toMatch(/not right/);
  expect(sparesLeft(db, id(GS))).toBe(7);
  expect(one<{ text: string }>(db, "select text from notifications where user_id = ? order by id desc", id(GS))!.text).toMatch(/spare code was used/);
});
it("turning it off needs a code and closes the council tools again", () => {
  const { secret } = setUp(); later();
  expect(turnOff(db, who(GS), { code: wrong(secret) })?.error).toBeTruthy();
  expect(turnOff(db, who(GS), { code: now(secret) })?.ok).toBeTruthy();
  expect([isOn(db, id(GS)), sessionViewer(db, "own-phone")!.locked]).toEqual([false, true]);
});
it("only the admin can turn it off for a council member who lost the phone, never for themselves", () => {
  setUp();
  for (const name of ["Tara Srivastava", "Mohit Saxena", "Riya Sharma", GS]) expect(() => clearFor(db, who(name), id(GS)), name).toThrow(/cannot do this/);
  clearFor(db, who("Platform Admin"), id(GS));
  expect([isOn(db, id(GS)), sessionViewer(db, "own-phone")]).toEqual([false, null]);
  expect(one(db, "select 1 from audit_log where action = 'Turned off two-step sign-in for someone'")).toBeTruthy();
  expect(() => clearFor(db, who("Platform Admin"), id(GS))).toThrow(/not on/);
});
it("a new password link does not get around it, and a deleted account keeps no key", () => {
  setUp();
  const user = applyReset(db, createReset(db, who("Platform Admin"), id(GS)).split("/").at(-1)!, { password: "a-new-password" });
  expect(user).toBe(id(GS));
  expect(sessionViewer(db, signIn(GS, "after-reset"))).toBeNull();
  const me = id(GS);
  eraseAccount(db, me);
  expect(all(db, "select 1 from two_steps where user_id = ? union all select 1 from spare_codes where user_id = ?", me, me)).toEqual([]);
});
