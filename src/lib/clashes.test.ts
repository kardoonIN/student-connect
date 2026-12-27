import { beforeEach, describe, expect, it } from "vitest";
import { clashes, sameHall } from "./clashes";
import { decideEvent } from "./council";
import { all, one, openDb, run, type DB } from "./db";
import { createEvent, editEvent, getEvent } from "./events";
import { addDays, todayIST } from "./format";
import { loadViewer } from "./permissions";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const day = addDays(todayIST(), 40), DEV = "Dev Mishra", NEHA = "Neha Gupta", GS = "Aditi Rao", TECH = "Mohit Saxena";
const event = (over = {}) => ({ club: "robotics", title: "Drone demo", about: "We fly three drones.", venue: "Main Auditorium", day, from: "17:00", to: "19:00", ...over });
const song = (over = {}) => event({ club: "sargam", title: "Song night", ...over });
const approve = (id: number) => run(db, "update events set status = 'approved' where id = ?", id);
const at = (from: string, to: string, venue = "Main Auditorium", fest_id: number | null = null) => ({ starts_at: `${day}T${from}`, ends_at: `${day}T${to}`, venue, fest_id });
beforeEach(() => { db = openDb(":memory:"); run(db, "delete from events"); });

describe("clashing events", () => {
  it("knows one hall written in two ways, and keeps numbered halls apart", () => {
    for (const [a, b] of [["Auditorium", "main auditorium, Sample College"], ["Seminar Hall-1", "seminar hall 1"], ["Lawn", "The Lawn"]]) expect(sameHall(a, b), `${a} ${b}`).toBe(true);
    for (const [a, b] of [["Hall 1", "Hall 2"], ["Hall 1", "Hall 12"], ["Lawn", "Auditorium"], ["[Venue to confirm]", "[Venue to confirm]"], ["", "Lawn"], ["Online", "Online"], ["Sample College", "Sample College"]]) expect(sameHall(a, b), `${a} ${b}`).toBe(false);
  });
  it("an approved event keeps its hall: the next one needs a clear yes, which is recorded", () => {
    approve(createEvent(db, who(DEV), event()));
    expect(() => createEvent(db, who(NEHA), song({ from: "18:00", to: "20:00" }))).toThrow(/Drone demo has this hall/);
    // Touching times, another day and another hall are free.
    createEvent(db, who(NEHA), song({ from: "19:00", to: "20:00" }));
    createEvent(db, who(NEHA), song({ day: addDays(day, 1) }));
    createEvent(db, who(NEHA), song({ venue: "Lawn" }));
    const id = createEvent(db, who(NEHA), song({ anyway: "1" }));
    expect(one<{ detail: string }>(db, "select detail from audit_log where target = ?", `event ${id}`)!.detail).toBe("Song night, shares the hall with Drone demo");
  });
  it("a General Secretary's own event, live at once, is stopped in the same way", () => {
    approve(createEvent(db, who(DEV), event()));
    expect(() => createEvent(db, who(GS), event({ club: "", title: "Council meet" }))).toThrow(/Drone demo has this hall/);
  });
  it("an event that waits is only a warning, and its name stays with the people who may see it", () => {
    createEvent(db, who(DEV), event());
    const seen = (name: string) => clashes(db, who(name), at("18:00", "20:00"));
    expect(seen(NEHA)).toMatchObject([{ id: 0, title: "", by: "", hall: true, sure: false }]);
    for (const name of [DEV, TECH, GS]) expect(seen(name)[0].title, name).toBe("Drone demo");
    createEvent(db, who(NEHA), song());
    // In another hall nobody is told that something waits.
    expect(clashes(db, who(NEHA), at("18:00", "20:00", "Lawn")).map(c => c.title)).toEqual([]);
  });
  it("shows approved events at the same time elsewhere, but not those of the same fest", () => {
    const id = createEvent(db, who(DEV), event()); approve(id);
    expect(clashes(db, who(NEHA), at("18:00", "20:00", "Lawn"))).toMatchObject([{ title: "Drone demo", hall: false, sure: true }]);
    const fest = one<{ id: number }>(db, "select id from fests limit 1")!.id;
    run(db, "update events set fest_id = ? where id = ?", fest, id);
    expect(clashes(db, who(NEHA), at("18:00", "20:00", "Lawn", fest))).toEqual([]);
    expect(clashes(db, who(NEHA), at("18:00", "20:00", "Main Auditorium", fest))).toHaveLength(1);
    run(db, "update events set status = 'cancelled' where id = ?", id);
    expect(clashes(db, who(NEHA), at("18:00", "20:00"))).toEqual([]);
  });
  it("a change that waits asks for its new time without giving up the old one", () => {
    const id = createEvent(db, who(DEV), event()); approve(id);
    editEvent(db, who(DEV), id, event({ venue: "Lawn" }));
    expect(clashes(db, who(NEHA), at("17:00", "18:00", "Main Auditorium"))).toMatchObject([{ title: "Drone demo", hall: true, sure: true }]);
    expect(clashes(db, who(NEHA), at("17:00", "18:00", "Lawn"))).toMatchObject([{ id: 0, title: "", hall: true, sure: false }]);
    // An event never clashes with itself.
    expect(clashes(db, who(DEV), at("17:00", "18:00"), id)).toEqual([]);
  });
  it("moving into a taken hall needs the yes, but changing only the words does not", () => {
    approve(createEvent(db, who(DEV), event()));
    const id = createEvent(db, who(NEHA), song({ venue: "Lawn" }));
    expect(() => editEvent(db, who(NEHA), id, song())).toThrow(/Drone demo has this hall/);
    editEvent(db, who(NEHA), id, song({ anyway: "1" }));
    editEvent(db, who(NEHA), id, song({ about: "Songs by first-year students." }));
    expect(getEvent(db, id, null)!.venue).toBe("Main Auditorium");
  });
  it("the council cannot approve two events for one hall without having seen the warning", () => {
    const first = createEvent(db, who(DEV), event()), second = createEvent(db, who(DEV), event({ title: "Robot race" }));
    decideEvent(db, who(TECH), { id: first, decision: "yes" });
    expect(() => decideEvent(db, who(TECH), { id: second, decision: "yes" })).toThrow(/Drone demo now has this hall/);
    expect(getEvent(db, second, null)!.status).toBe("pending");
    decideEvent(db, who(TECH), { id: second, decision: "yes", anyway: "1" });
    expect(all<{ detail: string }>(db, "select detail from audit_log where action = 'Approved event' order by id").map(a => a.detail)).toEqual(["Drone demo", "Robot race: shares the hall with Drone demo"]);
  });
});
