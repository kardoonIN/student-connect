import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import * as f from "./fests";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";

let db: DB;
const id = (name: string) => one<{ id: number }>(db, "select id from users where name = ?", name)!.id;
const who = (name: string) => loadViewer(db, id(name))!;
const utsav = () => f.festBySlug(db, "utsav")!;
const GS = "Aditi Rao", JS = "Sana Ali", RIYA = "Riya Sharma"; // GS and JS run the cultural side
const edit = (over = {}) => ({ id: utsav().id, tagline: utsav().tagline, about: utsav().about, starts_on: "", ends_on: "", ...over });
const day = (n: number) => addDays(todayIST(), n);
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from fest_helpers"); run(db, "delete from notifications"); });
const alerts = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ?", id(name)).map(n => n.text);

describe("fest page", () => {
  it("only the council team of the fest's own side edits it", () => {
    for (const name of [RIYA, "Vikram Chauhan", "Tara Srivastava", "Mohit Saxena", "Dev Mishra", "Pooja Yadav"]) expect(() => f.editFest(db, who(name), edit({ starts_on: day(9) })), name).toThrow(/council team/);
    expect(f.festDates(utsav())).toBeNull();
    f.editFest(db, who(JS), edit({ starts_on: day(9), ends_on: day(11) }));
    expect(utsav()).toMatchObject({ starts_on: day(9), ends_on: day(11) });
    expect(utsav().source).not.toBe("");
    f.editFest(db, who(GS), edit({ about: "Our own words." }));
    expect(utsav()).toMatchObject({ source: "", starts_on: null });
  });
  it("refuses dates that make no sense and unsafe links", () => {
    const v = who(GS);
    expect(() => f.editFest(db, v, edit({ ends_on: day(3) }))).toThrow(/first day too/);
    expect(() => f.editFest(db, v, edit({ starts_on: day(5), ends_on: day(3) }))).toThrow(/before the first day/);
    expect(() => f.editFest(db, v, edit({ website: "javascript:alert(1)" }))).toThrow(/https/);
    expect(() => f.editFest(db, v, edit({ instagram: "https://example.com/x" }))).toThrow(/Instagram/);
  });
  it("shows dates only while they are ahead or on", () => {
    const at = (starts_on: string | null, ends_on: string | null) => f.festState({ starts_on, ends_on }, "2027-02-20");
    expect([at(null, null), at("2027-02-21", "2027-02-23"), at("2027-02-19", "2027-02-20"), at("2027-02-20", null), at("2027-02-17", "2027-02-19")]).toEqual(["none", "coming", "on", "on", "none"]);
  });
});

describe("volunteers", () => {
  it("offer, get an answer, and only the fest's team sees the list", () => {
    f.offerHelp(db, who(RIYA), { id: utsav().id, area: "stage", note: "I know lights." });
    expect(alerts(GS)).toHaveLength(1);
    f.offerHelp(db, who("Arjun Verma"), { id: utsav().id, area: "publicity" });
    expect(alerts(GS)).toHaveLength(1); // one unread alert, not one for each offer
    expect(alerts("Vikram Chauhan")).toEqual([]);
    for (const name of [RIYA, "Vikram Chauhan", "Mohit Saxena"]) {
      expect(() => f.helpers(db, who(name), utsav()), name).toThrow(/council team/);
      expect(() => f.answerHelp(db, who(name), { id: utsav().id, person: id(RIYA), answer: "yes" }), name).toThrow(/council team/);
    }
    expect(() => f.helpers(db, null, utsav())).toThrow();
    expect(f.helpers(db, who(JS), utsav()).map(h => h.name)).toEqual(["Arjun Verma", RIYA]);
    f.answerHelp(db, who(JS), { id: utsav().id, person: id(RIYA), answer: "yes" });
    f.answerHelp(db, who(JS), { id: utsav().id, person: id("Arjun Verma"), answer: "no" });
    expect(f.myHelp(db, who(RIYA), utsav().id)!.status).toBe("in");
    expect(alerts(RIYA)).toEqual(["You are a volunteer for Utsav: Stage."]);
    expect(f.helpers(db, who(JS), utsav()).map(h => h.name)).toEqual([RIYA]);
    expect(() => f.takeBackHelp(db, who("Arjun Verma"), { id: utsav().id })).toThrow(/no offer/);
    expect(() => f.offerHelp(db, who("Arjun Verma"), { id: utsav().id, area: "stage" })).toThrow(/already answered/);
    f.editFest(db, who(GS), edit({ starts_on: day(20) }));
    expect(alerts(RIYA).at(-1)).toMatch(/^Utsav is on/);
    f.takeBackHelp(db, who(RIYA), { id: utsav().id });
    expect(f.helpers(db, who(JS), utsav())).toEqual([]);
  });
  it("only confirmed students offer, and suspended people leave the list", () => {
    for (const name of ["Karan Singh", "Pooja Yadav"]) expect(() => f.offerHelp(db, who(name), { id: utsav().id, area: "stage" }), name).toThrow(/Students with a confirmed/);
    expect(() => f.offerHelp(db, who(GS), { id: utsav().id, area: "stage" })).toThrow(/already in the team/);
    f.offerHelp(db, who(RIYA), { id: utsav().id, area: "stage" });
    run(db, "update users set suspended = 1 where id = ?", id(RIYA));
    expect(f.helpers(db, who(GS), utsav())).toEqual([]);
  });
});
