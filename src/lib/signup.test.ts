import { beforeEach, describe, expect, it } from "vitest";
import { transact } from "./act";
import { mailProblem, phoneOf } from "./contact";
import { decideAccount, waitingPeople } from "./council";
import { all, one, openDb, run, type DB, type User } from "./db";
import { lastMail } from "./mail";
import { isVerified, loadViewer } from "./permissions";
import * as s from "./signup";

let db: DB;
beforeEach(() => { db = openDb(":memory:"); });
const student = { who: "1", branch: "CSE", name: "New Student", email: "New.Student@college.example ", phone: "98765 43210", password: "a-long-password", rules: "on" };
const alumnus = { ...student, who: "alumni", passout_year: "2019", email: "old@example.com", phone: "+44 7700 900123", proof: "I was in the 2019 CSE batch." };
const join = (o: Record<string, string> = {}) => transact(db, () => s.register(db, { ...student, ...o }));
const who = (id: number) => loadViewer(db, id)!;
const codeOf = (id: number) => /\d{6}/.exec(lastMail(db, who(id).user.email).body)![0];
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const later = (minutes: number) => { run(db, "update outbox set created_at = datetime(created_at, ?)", `-${minutes} minutes`); run(db, "update email_codes set expires_at = datetime(expires_at, ?)", `-${minutes} minutes`); };

describe("the address and the number", () => {
  it("accepts only the college's own domain for students", () => {
    for (const ok of ["a@college.example", " Riya.S-24_x@College.Example "]) expect(mailProblem(ok, false), ok).toBe("");
    for (const bad of ["a@gmail.com", "a@college.example.example.com", "a@mail.college.example", "a@xcollege.example", "a@college-example", "a@college.example@evil.com", "evil.com@college.example@x", "a+2@college.example",
      "a@coIlege.example", "a@сollege.example", "a @college.example", "@college.example", "a@college.example\nb@evil.com", "\"x@y\"@college.example", ""]) expect(mailProblem(bad, false), bad).not.toBe("");
    expect(mailProblem("old@example.com", true)).toBe("");
  });
  it("writes every form of an Indian mobile number the same way", () => {
    for (const ok of ["9876543210", "+91 98765 43210", "+91-98765-43210", "09876543210", "919876543210", "0091 9876543210"]) expect(phoneOf(ok, false), ok).toBe("+919876543210");
    for (const bad of ["", "5876543210", "987654321", "98765432101", "+44 7700 900123", "98765abc10"]) expect(phoneOf(bad, false), bad).toBeNull();
    expect(phoneOf("+44 7700 900123", true)).toBe("+447700900123");
    expect(phoneOf("+91 12345 67890", true)).toBeNull();
  });
});

describe("signing up", () => {
  it("makes an account that can do nothing until the code and then the council", () => {
    const id = join(), gs = who(1);
    expect(who(id).user).toMatchObject({ email: "new.student@college.example", phone: "+919876543210", email_ok: 0, verified: 0, year: 1 });
    expect(who(id).user.terms_at).not.toBe("");
    expect(waitingPeople(db, gs).map(p => p.id)).not.toContain(id);
    expect(() => decideAccount(db, gs, { id, decision: "yes" })).toThrow(/code from their email/);
    expect(s.confirmEmail(db, who(id), { code: codeOf(id) })?.ok).toMatch(/confirmed/);
    expect(isVerified(who(id))).toBe(false);
    decideAccount(db, gs, { id, decision: "yes" });
    expect(isVerified(who(id))).toBe(true);
  });
  it("refuses a missing phone, rules, or outside address, and stores nothing", () => {
    const before = all(db, "select 1 from users").length;
    for (const [bad, why] of [[{ phone: "" }, /10-digit/], [{ rules: "" }, /rules/], [{ email: "a@gmail.com" }, /college mail/], [{ who: "3", branch: "MBA" }, /2-year/], [{ password: "short" }, /8 characters/], [{ branch: "IT" }, /branch/]] as const) expect(() => join(bad as unknown as Record<string, string>)).toThrow(why);
    expect(all(db, "select 1 from users").length).toBe(before);
    expect(all(db, "select 1 from outbox")).toEqual([]);
  });
  it("takes alumni from any address with a sentence that only the council reads", () => {
    expect(() => join({ ...alumnus, proof: "yes" })).toThrow(/one sentence/);
    expect(() => join({ ...alumnus, passout_year: "1900" })).toThrow(/passed out/);
    const id = join(alumnus);
    expect(who(id).user).toMatchObject({ kind: "alumni", year: null, passout_year: 2019 });
    s.confirmEmail(db, who(id), { code: codeOf(id) });
    expect(waitingPeople(db, who(1)).find(p => p.id === id)).toMatchObject({ proof: alumnus.proof, phone: "+447700900123" });
    expect(() => waitingPeople(db, who(4))).toThrow(/permission/);
  });
  it("allows one account for each email and each phone, without saying which one is taken", () => {
    const id = join();
    s.confirmEmail(db, who(id), { code: codeOf(id) });
    expect(() => join({ phone: "9000000001" })).toThrow(/email or phone number already exists/);
    expect(() => join({ email: "other@college.example" })).toThrow(/email or phone number already exists/);
  });
  it("nobody can hold an address they have not proved, and the letters stay limited", () => {
    const first = join();
    expect(() => join()).toThrow(/just sent a code/);
    expect(who(first).user.suspended).toBe(0);
    later(2);
    const second = join();
    expect(second).not.toBe(first);
    expect(one<User>(db, "select * from users where id = ?", first)).toMatchObject({ phone: "", suspended: 1 });
    s.confirmEmail(db, who(second), { code: codeOf(second) });
    later(20);
    expect(() => join()).toThrow(/already exists/);
  });
});

describe("the code", () => {
  it("is stored only as a hash", () => {
    const id = join(), row = one<{ code_hash: string }>(db, "select code_hash from email_codes where user_id = ?", id)!;
    expect(row.code_hash).not.toContain(codeOf(id));
  });
  it("stops after five wrong tries, even with the right code", () => {
    const id = join(), code = codeOf(id);
    for (let i = 0; i < 5; i++) expect(s.confirmEmail(db, who(id), { code: wrong(code) })?.error).toBeTruthy();
    expect(s.confirmEmail(db, who(id), { code })?.error).toMatch(/new code/);
    expect(who(id).user.email_ok).toBe(0);
  });
  it("runs out after 15 minutes, and belongs to one person", () => {
    const id = join(), other = join({ email: "b@college.example", phone: "9000000002" });
    if (codeOf(id) !== codeOf(other)) expect(s.confirmEmail(db, who(other), { code: codeOf(id) })?.error).toMatch(/not right/);
    later(16);
    expect(s.confirmEmail(db, who(id), { code: codeOf(id) })?.error).toMatch(/run out/);
  });
  it("can be sent again after a minute, five times an hour, and the old one stops", () => {
    const id = join(), old = codeOf(id);
    expect(() => s.newCode(db, who(id))).toThrow(/one minute/);
    for (let i = 0; i < 4; i++) { later(2); s.newCode(db, who(id)); }
    if (codeOf(id) !== old) expect(s.confirmEmail(db, who(id), { code: old })?.error).toMatch(/not right/);
    later(2);
    expect(() => s.newCode(db, who(id))).toThrow(/too many codes/);
  });
  it("goes to a corrected address, under the same rules, and never after the email is proved", () => {
    const id = join();
    expect(() => s.changeEmail(db, who(id), { email: "a@gmail.com" })).toThrow(/college mail/);
    s.changeEmail(db, who(id), { email: "right@college.example" });
    expect(s.confirmEmail(db, who(id), { code: codeOf(id) })?.ok).toBeTruthy();
    expect(() => s.changeEmail(db, who(id), { email: "next@college.example" })).toThrow(/already confirmed/);
    expect(() => s.newCode(db, who(4))).toThrow(/already confirmed/);
  });
});

it("asks people who joined earlier for the rules once, and records it", () => {
  const nikhil = one<{ id: number }>(db, "select id from users where name = 'Nikhil Bansal'")!.id;
  expect(who(nikhil).user.terms_at).toBe("");
  s.acceptRules(db, who(nikhil)); s.acceptRules(db, who(nikhil));
  expect(who(nikhil).user.terms_at).not.toBe("");
  expect(all(db, "select 1 from audit_log where actor_id = ? and action like 'Accepted%'", nikhil)).toHaveLength(1);
  run(db, "update users set suspended = 1, terms_at = '' where id = ?", nikhil);
  expect(() => s.acceptRules(db, who(nikhil))).toThrow(/suspended/);
});
