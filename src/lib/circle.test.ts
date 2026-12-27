import { beforeEach, describe, expect, it } from "vitest";
import * as c from "./circle";
import { all, one, openDb, run, type DB } from "./db";
import { addFlag, decideFlag, openFlags } from "./flags";
import { blockPerson } from "./people";
import { loadViewer } from "./permissions";
import { canServePhoto } from "./posts";

let db: DB;
beforeEach(() => { db = openDb(":memory:"); for (const t of ["circle", "moments", "talks"]) run(db, `delete from ${t}`); });
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const form = (name: string) => { const f = new FormData(); f.set("id", String(id(name))); return f; };
const RIYA = "Riya Sharma", DEV = "Dev Mishra", NEHA = "Neha Gupta", GS = "Aditi Rao", POOJA = "Pooja Yadav";
const connect = (a: string, b: string) => {
  const ch = run(db, "insert into channels (slug, name, kind) values (?, 'Private talk', 'talk')", `t-${a}-${b}`).lastInsertRowid;
  run(db, "insert into talks (channel_id, from_id, to_id, status) values (?, ?, ?, 'accepted')", Number(ch), id(a), id(b));
};
const PHOTO = "0123456789abcdef0123456789abcdef.webp";
const share = (name: string, audience = "circle", photo: string | null = null) => {
  c.addMoment(db, who(name), { body: `Hello from ${name}`, audience, allowed: "on" }, photo ? { name: photo, width: 4, height: 3 } : null);
  return one<{ id: number }>(db, "select max(id) id from moments")!.id;
};
const sees = (viewer: string, m: number) => c.liveMoments(db, who(viewer)).some(s => s.moments.some(x => x.id === m));

describe("close circle", () => {
  it("takes only connected people, and tells nobody", () => {
    expect(() => c.addToCircle(db, who(RIYA), form(DEV))).toThrow(/connected/);
    expect(() => c.addToCircle(db, who(POOJA), form(DEV))).toThrow(/confirm/);
    connect(RIYA, DEV);
    const quiet = () => [all(db, "select 1 from notifications").length, all(db, "select 1 from audit_log").length], before = quiet();
    expect(c.canAdd(db, who(RIYA)).map(p => p.name)).toEqual([DEV]);
    c.addToCircle(db, who(RIYA), form(DEV));
    expect(c.circlePeople(db, who(RIYA)).map(p => p.name)).toEqual([DEV]);
    expect(c.canAdd(db, who(RIYA))).toEqual([]);
    expect(c.circlePeople(db, who(DEV))).toEqual([]);
    expect(c.inMyCircle(db, who(DEV), id(RIYA))).toBe(false);
    c.removeFromCircle(db, who(DEV), form(RIYA)); // changes only my own list
    expect(c.inMyCircle(db, who(RIYA), id(DEV))).toBe(true);
    c.removeFromCircle(db, who(RIYA), form(DEV));
    expect(c.circlePeople(db, who(RIYA))).toEqual([]);
    expect(quiet()).toEqual(before);
  });
  it("leaves out people who were blocked or suspended", () => {
    connect(RIYA, DEV); connect(RIYA, NEHA);
    c.addToCircle(db, who(RIYA), form(DEV)); c.addToCircle(db, who(RIYA), form(NEHA));
    blockPerson(db, who(DEV), form(RIYA));
    run(db, "update users set suspended = 1 where name = ?", NEHA);
    expect(c.circlePeople(db, who(RIYA))).toEqual([]);
  });
});

describe("moments", () => {
  it("reach only the chosen people, and never say who chose whom", () => {
    connect(RIYA, DEV); connect(RIYA, NEHA);
    c.addToCircle(db, who(RIYA), form(DEV));
    const circle = share(RIYA), linked = share(RIYA, "connections"), open = share(RIYA, "everyone");
    for (const [name, seen] of [[RIYA, [true, true, true]], [DEV, [true, true, true]], [NEHA, [false, true, true]], ["Arjun Verma", [false, false, true]], [GS, [false, false, true]], [POOJA, [false, false, false]]] as const) {
      expect([circle, linked, open].map(m => sees(name, m)), name).toEqual(seen);
      expect([circle, linked, open].map(m => !!c.momentFor(db, who(name), m)), name).toEqual(seen);
    }
    expect(c.liveMoments(db, null)).toEqual([]);
    expect(c.liveMoments(db, who(DEV))[0].moments.map(m => m.audience)).toEqual([null, null, null]);
    expect(c.liveMoments(db, who(RIYA))[0].moments.map(m => m.audience)).toEqual(["circle", "connections", "everyone"]);
    c.removeFromCircle(db, who(RIYA), form(DEV));
    expect(sees(DEV, circle)).toBe(false);
  });
  it("disappear for blocked people, when the writer is suspended, and after 24 hours, the writer included", () => {
    const m = share(RIYA, "everyone", PHOTO);
    expect(sees(DEV, m)).toBe(true);
    blockPerson(db, who(DEV), form(RIYA));
    expect(sees(DEV, m)).toBe(false);
    run(db, "update users set suspended = 1 where name = ?", RIYA);
    expect(sees(NEHA, m)).toBe(false);
    run(db, "update users set suspended = 0 where name = ?", RIYA);
    expect(c.clearMoments(db)).toEqual([]);
    run(db, "update moments set expires_at = datetime('now', '-1 second')");
    for (const n of [RIYA, NEHA, GS]) { expect(sees(n, m)).toBe(false); expect(c.momentFor(db, who(n), m)).toBeNull(); expect(c.canOpenMomentPhoto(db, who(n), PHOTO)).toBe(false); }
    expect(c.clearMoments(db)).toEqual([PHOTO]);
    expect(all(db, "select 1 from moments")).toEqual([]);
  });
  it("keep their photo for the same people, and away from the open photo address", () => {
    connect(RIYA, DEV); c.addToCircle(db, who(RIYA), form(DEV));
    share(RIYA, "circle", PHOTO);
    expect(c.canOpenMomentPhoto(db, who(DEV), PHOTO)).toBe(true);
    for (const v of [who(NEHA), who(GS), who(POOJA), null]) expect(c.canOpenMomentPhoto(db, v, PHOTO)).toBe(false);
    expect(c.canOpenMomentPhoto(db, who(DEV), "../data.db")).toBe(false);
    for (const n of [RIYA, DEV, GS]) expect(canServePhoto(db, PHOTO, who(n))).toBe(false);
  });
  it("are refused when empty, too long, without a yes for the photo, or too many", () => {
    const add = (o: object, photo = false) => () => c.addMoment(db, who(RIYA), { body: "", audience: "circle", ...o }, photo ? { name: PHOTO, width: 1, height: 1 } : null);
    expect(add({ body: "  " })).toThrow(/few words/);
    expect(add({ body: "x".repeat(281) })).toThrow(/280/);
    expect(add({ body: "x", audience: "council" })).toThrow(/who can see/);
    expect(add({}, true)).toThrow(/said yes/);
    expect(() => c.addMoment(db, who(POOJA), { body: "hi", audience: "everyone" }, null)).toThrow(/confirm/);
    for (let i = 0; i < 10; i++) add({ body: "hi" })();
    expect(add({ body: "hi" })).toThrow(/10 moments/);
  });
  it("can be deleted only by the writer", () => {
    const m = share(RIYA, "everyone");
    for (const n of [DEV, GS]) expect(() => c.endMoment(db, who(n), m)).toThrow(/your own/);
    c.endMoment(db, who(RIYA), m);
    expect(sees(DEV, m)).toBe(false);
  });
  it("open to the council only while reported, even after the day is over, and never to the writer as council", () => {
    connect(RIYA, DEV); c.addToCircle(db, who(RIYA), form(DEV));
    const m = share(RIYA, "circle", PHOTO), report = { kind: "moment", id: m, reason: "Abuse or hate" };
    expect(() => addFlag(db, who(NEHA), report)).toThrow(/no longer exists/);
    expect(() => addFlag(db, who(RIYA), report)).toThrow(/yourself/);
    addFlag(db, who(DEV), report);
    run(db, "update moments set expires_at = datetime('now', '-1 hour')");
    expect(c.clearMoments(db)).toEqual([]); // kept for the council
    expect(c.momentFor(db, who(GS), m)).toMatchObject({ body: `Hello from ${RIYA}` });
    expect(c.canOpenMomentPhoto(db, who(GS), PHOTO)).toBe(true);
    for (const n of [RIYA, DEV, NEHA]) expect(c.momentFor(db, who(n), m)).toBeNull();
    expect(openFlags(db, who(GS))[0]).toMatchObject({ kind: "moment", title: `A moment by ${RIYA}`, link: `/circle/${m}` });
    expect(sees(GS, m)).toBe(false);
    decideFlag(db, who(GS), "moment", m, true);
    expect(c.momentFor(db, who(GS), m)).toBeNull();
    expect(c.clearMoments(db)).toEqual([PHOTO]);
    expect(all(db, "select 1 from flags where kind = 'moment'")).toEqual([]);
  });
});
