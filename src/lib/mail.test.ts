import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { transact } from "./act";
import { all, one, openDb, run, type DB } from "./db";
import { deliverNext, lastMail } from "./mail";
import { loadViewer } from "./permissions";
import { confirmEmail, newCode, register } from "./signup";
import { smtpDelivery } from "./smtp";
import { smtpSettings } from "./smtp-settings";
import { startProblems } from "./config";

const env = { NODE_ENV: "production", SC_LOCAL: "0", SC_DEMO: "0", SC_SMTP_ENABLED: "1",
  SC_SMTP_HOST: "127.0.0.1", SC_SMTP_PORT: "587", SC_SMTP_USER: "test", SC_SMTP_PASS: "fixture",
  SC_SMTP_FROM: "office@college.example" };
const student = { who: "1", branch: "CSE", name: "New Student", email: "new.student@college.example",
  phone: "98765 43210", password: "a-long-password", rules: "on" };
let db: DB;
const signup = () => transact(db, () => register(db, student));
const ready = () => run(db, "update verification_mail set due_at = datetime('now', '-1 second')");
const queue = () => all<{ id: string; attempts: number; delay: number }>(db,
  "select id, attempts, unixepoch(due_at) - unixepoch('now') delay from verification_mail");
beforeEach(() => {
  db = openDb(":memory:");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
});
afterEach(() => { db.close(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("requires explicit production settings, with no delivery in local or demo mode", () => {
  for (const extra of [{ SC_LOCAL: "1" }, { SC_DEMO: "1" }, { NODE_ENV: "development" }, { SC_SMTP_ENABLED: "0" }])
    expect(smtpSettings({ ...env, ...extra })).toBeNull();
  expect(startProblems({ ...env, SC_SMTP_PASS: "" }).join(" ")).toContain("SMTP");
  expect(() => smtpSettings({ ...env, SC_SMTP_FROM: "invalid" })).toThrow();
  vi.stubEnv("SC_SMTP_ENABLED", "0");
  expect(signup).toThrow(/unavailable/);
  vi.stubEnv("SC_LOCAL", "1");
  signup();
  expect(lastMail(db, student.email).body).toMatch(/\d{6}/);
  vi.stubEnv("SC_LOCAL", "0");
  vi.stubEnv("SC_SMTP_ENABLED", "1");
  expect(queue()).toEqual([]);
});

it("rolls the delivery back with signup", () => {
  expect(() => transact(db, () => { register(db, student); throw Error("rollback"); })).toThrow("rollback");
  expect(queue()).toEqual([]);
  expect(all(db, "select * from email_codes")).toEqual([]);
});

it("uses a bounded retry schedule and keeps one rate-limit record", async () => {
  signup();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fail = vi.fn().mockRejectedValue({ responseCode: 451, message: "private recipient" });
  for (const delay of [30, 120, 300]) {
    await deliverNext(db, fail);
    expect(Math.abs(queue()[0].delay - delay)).toBeLessThan(3);
    expect(await deliverNext(db, fail)).toBe(false);
    ready();
  }
  await deliverNext(db, fail);
  expect(fail).toHaveBeenCalledTimes(4);
  expect(queue()).toEqual([]);
  expect(all(db, "select id from outbox")).toHaveLength(1);
  expect(JSON.stringify(log.mock.calls)).not.toContain("private recipient");
});

it("reclaims an interrupted delivery only after the lease expires", async () => {
  signup();
  run(db, "update verification_mail set due_at = datetime('now', '+2 minutes'), attempts = 1");
  const send = vi.fn().mockResolvedValue(undefined);
  expect(await deliverNext(db, send)).toBe(false);
  ready();
  expect(await deliverNext(db, send)).toBe(true);
  expect(send).toHaveBeenCalledTimes(1);
  expect(queue()).toEqual([]);
});

it("schedules a retry on a connection timeout", async () => {
  signup();
  await deliverNext(db, async () => { throw { code: "ETIMEDOUT" }; });
  expect(queue()[0].delay).toBeGreaterThan(0);
});

it("does not retry permanent rejection", async () => {
  signup();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await deliverNext(db, async () => { throw { responseCode: 550 }; });
  expect(queue()).toEqual([]);
});

it.each(["expired", "deleted", "locked", "changed"])("discards a code when %s", async reason => {
  signup();
  if (reason === "expired") run(db, "update email_codes set expires_at = datetime('now')");
  if (reason === "deleted") run(db, "delete from email_codes");
  if (reason === "locked") run(db, "update email_codes set tries = 5");
  if (reason === "changed") run(db, "update users set email = 'changed@college.example' where email = ?", student.email);
  const send = vi.fn();
  await deliverNext(db, send);
  expect(send).not.toHaveBeenCalled();
  expect(queue()).toEqual([]);
});

it("prevents concurrent claims and keeps a replacement safe from stale completion", async () => {
  const id = signup();
  const old = queue()[0].id;
  let finish!: () => void;
  const sending = deliverNext(db, () => new Promise<void>(resolve => { finish = resolve; }));
  expect(await deliverNext(db, vi.fn())).toBe(false);
  run(db, "update outbox set created_at = datetime('now', '-2 minutes')");
  newCode(db, loadViewer(db, id)!);
  finish();
  await sending;
  expect(queue()).toHaveLength(1);
  expect(queue()[0].id).not.toBe(old);
});

it("delivers through authenticated STARTTLS on loopback after a temporary refusal and verifies the code", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sc-mail-"));
  let server: SMTPServer | undefined;
  try {
    execFileSync(process.env.OPENSSL_BIN || "openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", "key.pem", "-out", "cert.pem", "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost"],
      { cwd: dir, stdio: "ignore" });
    const cert = readFileSync(join(dir, "cert.pem"), "utf8");
    const received: string[] = [];
    server = new SMTPServer({
      key: readFileSync(join(dir, "key.pem")), cert, disableReverseLookup: true,
      onAuth(auth, session, done) {
        if (session.secure && auth.username === env.SC_SMTP_USER && auth.password === env.SC_SMTP_PASS)
          done(null, { user: "test" });
        else done(Error("Authentication required"));
      },
      onData(stream, _session, done) {
        let message = "";
        stream.on("data", chunk => { message += chunk.toString(); });
        stream.on("end", () => {
          received.push(message);
          if (received.length === 1) done(Object.assign(Error("Temporary failure"), { responseCode: 451 }));
          else done();
        });
      },
    });
    await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
    const address = server.server.address();
    if (!address || typeof address === "string") throw Error("No loopback listener");
    const send = smtpDelivery({ ...smtpSettings(env)!, port: address.port }, cert);
    const id = signup();
    expect(lastMail(db, student.email).body).toBe("");
    await deliverNext(db, send);
    expect(queue()[0].attempts).toBe(1);
    ready();
    await deliverNext(db, send);
    expect(received).toHaveLength(2);
    expect(received[1]).toContain(student.email);
    expect(received[1].match(/Message-ID: .+/i)?.[0]).toEqual(received[0].match(/Message-ID: .+/i)?.[0]);
    const code = /Your code is (\d{6})/.exec(received[1])?.[1];
    expect(code).toBeTruthy();
    expect(confirmEmail(db, loadViewer(db, id)!, { code })?.ok).toContain("confirmed");
    expect(one<{ email_ok: number }>(db, "select email_ok from users where id = ?", id)?.email_ok).toBe(1);
    expect(queue()).toEqual([]);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
