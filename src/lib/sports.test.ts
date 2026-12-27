import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";
import { addTo, comingMatches, liveMatches, matchById, moveMatch, results, saveMatch, tapScore, typeScore, wicket } from "./sports";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const GS = "Vikram Chauhan";
const match = (over = {}) => ({ sport: "Cricket", side_a: "CSE", side_b: "ECE", day: addDays(todayIST(), 1), at: "16:00", ...over });
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from matches"); });

describe("matches", () => {
  it("only the sports side of the council adds, scores and finishes", () => {
    const id = saveMatch(db, who(GS), match());
    for (const name of ["Riya Sharma", "Aditi Rao", "Mohit Saxena", "Tara Srivastava", "Dev Mishra", "Pooja Yadav"]) {
      expect(() => saveMatch(db, who(name), match()), name).toThrow(/sports council/);
      expect(() => saveMatch(db, who(name), match({ id })), name).toThrow(/sports council/);
      expect(() => moveMatch(db, who(name), { id, to: "live" }), name).toThrow(/sports council/);
      expect(() => tapScore(db, who(name), { id, side: "a", by: 1 }), name).toThrow(/sports council/);
      expect(() => typeScore(db, who(name), { id, score_a: "1", score_b: "0" }), name).toThrow(/sports council/);
    }
    run(db, "insert into roles (user_id, role, wing) values ((select id from users where name = 'Riya Sharma'), 'joint_secretary', 'sports')");
    expect(moveMatch(db, who("Riya Sharma"), { id, to: "live" })).toMatch(/live/);
  });
  it("goes from planned to live to done, and a slip can be undone", () => {
    const id = saveMatch(db, who(GS), match()), v = who(GS), now = () => matchById(db, id)!;
    expect(comingMatches(db)).toHaveLength(1);
    expect(() => tapScore(db, v, { id, side: "a", by: 1 })).toThrow(/Start the match/);
    expect(() => moveMatch(db, v, { id, to: "done", winner: "a" })).toThrow(/already changed/);
    moveMatch(db, v, { id, to: "live" });
    expect(now()).toMatchObject({ status: "live", score_a: "0", score_b: "0" });
    for (const by of [4, 6, "wicket", 1, -1]) tapScore(db, v, { id, side: "a", by });
    expect(now()).toMatchObject({ score_a: "10/1", score_b: "0" });
    expect(() => tapScore(db, v, { id, side: "a", by: 5 })).toThrow(/does not fit/);
    typeScore(db, v, { id, score_a: "142/6", score_b: "88/3", note: "12.4 overs" });
    expect(liveMatches(db)[0]).toMatchObject({ score_a: "142/6", note: "12.4 overs" });
    expect(() => moveMatch(db, v, { id, to: "done" })).toThrow(/who won/);
    expect(moveMatch(db, v, { id, to: "done", winner: "a" })).toBe("Result saved. CSE won.");
    expect(results(db)[0]).toMatchObject({ winner: "a", status: "done" });
    moveMatch(db, v, { id, to: "live" });
    expect(now()).toMatchObject({ winner: "", score_a: "142/6" });
    expect(all(db, "select 1 from audit_log where action = 'Finished match'")).toHaveLength(1);
  });
  it("checks the details, and keeps the score when they change", () => {
    const v = who(GS), id = saveMatch(db, v, match({ fest: "khel-week" }));
    expect(matchById(db, id)).toMatchObject({ fest_slug: "khel-week", venue: "[Ground to confirm]" });
    expect(() => saveMatch(db, v, match({ side_b: "cse" }))).toThrow(/different names/);
    expect(() => saveMatch(db, v, match({ sport: "Betting" }))).toThrow(/Choose the game/);
    expect(() => saveMatch(db, v, match({ fest: "nothing" }))).toThrow(/Choose a fest/);
    moveMatch(db, v, { id, to: "live" }); tapScore(db, v, { id, side: "b", by: 2 });
    saveMatch(db, v, match({ id, venue: "Main ground" }));
    expect(matchById(db, id)).toMatchObject({ venue: "Main ground", score_b: "2", status: "live", fest_slug: null });
  });
  it("adds to scores written as text", () => {
    expect([addTo("", 1), addTo("142/6", 4), addTo("0", -1), addTo("9 (2)", 1), addTo("won", 1)]).toEqual(["1", "146/6", "0", "10 (2)", null]);
    expect([wicket(""), wicket("142"), wicket("142/6 (18)"), wicket("90/10")]).toEqual(["0/1", "142/1", "142/7 (18)", "90/10"]);
  });
});
