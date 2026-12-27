import { beforeEach, describe, expect, it } from "vitest";
import { all, one, openDb, run, type DB } from "./db";
import { decideEvent, pendingEvents } from "./council";
import { byDay, attendees, cancelEvent, canSeeEvent, checkIn, createEvent, editEvent, eventDesks, getEvent, icsFile, knownGoing, markHere, placesLeft, remindToday, toggleGoing } from "./events";
import { addDays, nowIST, todayIST } from "./format";
import { loadViewer } from "./permissions";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const tomorrow = addDays(todayIST(), 1);
const event = (over = {}) => ({ club: "robotics", title: "Drone demo", about: "We fly three drones.", venue: "Main ground", day: tomorrow, from: "17:00", to: "19:00", anyway: "1", ...over }); // halls are tested in clashes.test.ts
beforeEach(() => { db = openDb(":memory:"); });

describe("events", () => {
  it("only the club's own coordinator can post for it, and it waits for approval", () => {
    expect(() => createEvent(db, who("Neha Gupta"), event())).toThrow(/coordinators/);
    expect(() => createEvent(db, who("Aditi Rao"), event())).toThrow(/coordinators/);
    expect(() => createEvent(db, who("Dev Mishra"), event({ club: "" }))).toThrow(/coordinators/);
    const id = createEvent(db, who("Dev Mishra"), event());
    const e = getEvent(db, id, null)!;
    expect(e.status).toBe("pending");
    expect(canSeeEvent(null, e)).toBe(false);
    expect(canSeeEvent(who("Riya Sharma"), e)).toBe(false);
    expect(canSeeEvent(who("Mohit Saxena"), e)).toBe(true);
  });
  it("an end time after midnight belongs to the next day; past events are refused", () => {
    const id = createEvent(db, who("Dev Mishra"), event({ from: "21:00", to: "00:30" }));
    expect(getEvent(db, id, null)!.ends_at).toBe(`${addDays(tomorrow, 1)}T00:30`);
    expect(() => createEvent(db, who("Dev Mishra"), event({ day: "2020-01-01" }))).toThrow(/future/);
  });
  it("only confirmed people register, only for approved events, and are told if it is cancelled", () => {
    const id = createEvent(db, who("Dev Mishra"), event());
    expect(() => toggleGoing(db, who("Riya Sharma"), id, true)).toThrow(/not open/);
    run(db, "update events set status = 'approved' where id = ?", id);
    expect(() => toggleGoing(db, who("Pooja Yadav"), id, true)).toThrow(/confirm/);
    toggleGoing(db, who("Riya Sharma"), id, true);
    expect(getEvent(db, id, 6)).toMatchObject({ going: 1, mine: 1 });
    expect(() => cancelEvent(db, who("Neha Gupta"), id)).toThrow();
    // Robotics is in the technical wing, so the cultural General Secretary and a Joint Secretary leave it alone.
    for (const name of ["Aditi Rao", "Sana Ali", "Mohit Saxena"]) expect(() => cancelEvent(db, who(name), id), name).toThrow(/cannot cancel/);
    cancelEvent(db, who("Dev Mishra"), id);
    expect(all(db, "select 1 from notifications where user_id = 6 and text like 'Cancelled%'")).toHaveLength(1);
  });
});

it("puts the next seven days in order, with one that is still on under today", () => {
  const at = (d: string) => ({ starts_at: d + "T10:00" }), days = byDay([at("2027-02-19"), at("2027-02-20"), at("2027-02-26"), at("2027-02-27")], "2027-02-20");
  expect(days.map(d => d.events.length)).toEqual([2, 0, 0, 0, 0, 0, 1]);
});

it("a council event belongs to its own wing: others cannot cancel it or see its guests", () => {
  const id = createEvent(db, who("Tara Srivastava"), event({ club: "" })), e = getEvent(db, id, null)!;
  expect(e).toMatchObject({ wing: "technical", status: "approved" });
  for (const name of ["Aditi Rao", "Sana Ali", "Dev Mishra"]) {
    expect(() => attendees(db, who(name), e), name).toThrow(/organisers/);
    expect(() => cancelEvent(db, who(name), id), name).toThrow(/cannot cancel/);
  }
  expect(attendees(db, who("Mohit Saxena"), e)).toEqual([]);
  cancelEvent(db, who("Mohit Saxena"), id);
});

describe("places, kinds, fests and who has to check", () => {
  it("refuses people when it is full, and opens a place when someone drops out", () => {
    const id = createEvent(db, who("Dev Mishra"), event({ places: "1", kind: "Workshop", fest: "utsav" }));
    run(db, "update events set status = 'approved' where id = ?", id);
    expect(getEvent(db, id, null)).toMatchObject({ places: 1, kind: "Workshop", fest_slug: "utsav" });
    toggleGoing(db, who("Riya Sharma"), id, true);
    expect(placesLeft(getEvent(db, id, null)!)).toBe(0);
    expect(() => toggleGoing(db, who("Arjun Verma"), id, true)).toThrow(/places are taken/);
    toggleGoing(db, who("Riya Sharma"), id, true); // someone who is in stays in
    toggleGoing(db, who("Riya Sharma"), id, false);
    toggleGoing(db, who("Arjun Verma"), id, true);
    expect(getEvent(db, id, null)!.going).toBe(1);
  });
  it("without a number anyone can come; wrong values are refused", () => {
    expect(placesLeft(getEvent(db, createEvent(db, who("Dev Mishra"), event({ places: "" })), null)!)).toBeNull();
    for (const over of [{ places: "0" }, { places: "many" }, { kind: "Party" }, { fest: "nothing" }]) expect(() => createEvent(db, who("Dev Mishra"), event(over)), JSON.stringify(over)).toThrow();
  });
  it("the form's promise matches what happens: only the General Secretary's own wing is live at once", () => {
    const live = (name: string, slug: string) => eventDesks(db, who(name)).find(d => d.slug === slug)?.live;
    expect([live("Aditi Rao", ""), live("Mohit Saxena", ""), live("Dev Mishra", "robotics"), live("Dev Mishra", "")]).toEqual([true, false, false, undefined]);
    // The cultural General Secretary who also coordinates a technical club waits for the technical side there.
    run(db, "insert into roles (user_id, role, club_id) select 1, 'coordinator', id from clubs where slug in ('robotics', 'sargam')");
    expect([live("Aditi Rao", "robotics"), live("Aditi Rao", "sargam")]).toEqual([false, true]);
    for (const club of ["", "robotics", "sargam"])
      expect(getEvent(db, createEvent(db, who("Aditi Rao"), event({ club })), null)!.status, club).toBe(live("Aditi Rao", club) ? "approved" : "pending");
  });
});

const id = (name: string) => who(name).user.id;
/** An approved Robotics event with these people going. It starts now unless told otherwise. */
const running = (names: string[], starts = nowIST(), ends = addDays(todayIST(), 1) + "T23:00") => {
  const e = createEvent(db, who("Dev Mishra"), event());
  run(db, "update events set status = 'approved', starts_at = ?, ends_at = ? where id = ?", starts, ends, e);
  for (const n of names) run(db, "insert into rsvps (event_id, user_id) values (?, ?)", e, id(n));
  return e;
};

describe("people at an event", () => {
  it("names only for the organisers: not for students, other clubs, or the council at a club's event", () => {
    const e = getEvent(db, running(["Riya Sharma"]), null)!;
    for (const name of ["Riya Sharma", "Neha Gupta", "Aditi Rao", "Mohit Saxena", "Pooja Yadav"]) {
      expect(() => attendees(db, who(name), e)).toThrow(/organisers/);
      expect(() => markHere(db, who(name), e.id, id("Riya Sharma"), true)).toThrow(/organisers/);
    }
    expect(() => attendees(db, null, e)).toThrow(/organisers/);
    expect(attendees(db, who("Dev Mishra"), e)).toEqual([{ id: 6, name: "Riya Sharma", kind: "student", year: 2, branch: "CSE", passout_year: null, here: 0 }]);
    run(db, "update events set club_id = null where id = ?", e.id);
    expect(attendees(db, who("Mohit Saxena"), getEvent(db, e.id, null)!)).toHaveLength(1);
  });
  it("marks a person present and takes it back, only for people who registered", () => {
    const e = running(["Riya Sharma"]), here = () => attendees(db, who("Dev Mishra"), getEvent(db, e, null)!)[0].here;
    markHere(db, who("Dev Mishra"), e, id("Riya Sharma"), true);
    expect(here()).toBe(1);
    markHere(db, who("Dev Mishra"), e, id("Riya Sharma"), false);
    expect(here()).toBe(0);
    expect(() => markHere(db, who("Dev Mishra"), e, id("Arjun Verma"), true)).toThrow(/no longer on the list/);
  });
  it("opens 2 hours before the start and closes 24 hours after the end", () => {
    const e = { status: "approved", starts_at: "2027-02-26T01:00", ends_at: "2027-02-26T03:30" } as const;
    expect(checkIn(e, "2027-02-25T22:59").open).toBe(false);
    expect(checkIn(e, "2027-02-25T23:00")).toEqual({ opens: "2027-02-25T23:00", closes: "2027-02-27T03:30", open: true });
    expect(checkIn(e, "2027-02-27T03:30").open).toBe(true);
    expect(checkIn(e, "2027-02-27T03:31").open).toBe(false);
    expect(checkIn({ ...e, status: "cancelled" }, "2027-02-26T02:00").open).toBe(false);
    const later = running(["Riya Sharma"], addDays(todayIST(), 2) + "T10:00", addDays(todayIST(), 2) + "T12:00");
    expect(() => markHere(db, who("Dev Mishra"), later, id("Riya Sharma"), true)).toThrow(/2 hours before/);
  });
});

describe("people you know who are going", () => {
  const known = (e: number, name: string | null) => knownGoing(db, name ? who(name) : null, e).map(p => p.name);
  const talk = (from: string, to: string, status = "accepted") => {
    const { lastInsertRowid } = run(db, "insert into channels (slug, name, kind) values (?, 'Private talk', 'talk')", `talk-${from}-${to}`);
    run(db, "insert into talks (channel_id, from_id, to_id, status) values (?, ?, ?, ?)", lastInsertRowid, id(from), id(to), status);
  };
  it("are people in the same club, or with an accepted talk; never oneself or strangers", () => {
    const e = running(["Neha Gupta", "Riya Sharma", "Karan Singh", "Aditi Rao"]);
    expect(known(e, "Riya Sharma")).toEqual(["Neha Gupta"]);
    expect(known(e, "Arjun Verma")).toEqual([]);
    // The council shares no club, so two council members do not count as one.
    expect(known(e, "Mohit Saxena")).toEqual([]);
    talk("Karan Singh", "Arjun Verma");
    expect(known(e, "Arjun Verma")).toEqual(["Karan Singh"]);
    expect(known(e, null)).toEqual([]);
    expect(known(e, "Pooja Yadav")).toEqual([]);
  });
  it("leave out waiting talks, ended members, suspended people, and members who are not listed", () => {
    const e = running(["Neha Gupta", "Riya Sharma", "Karan Singh"]);
    talk("Karan Singh", "Arjun Verma", "pending");
    expect(known(e, "Arjun Verma")).toEqual([]);
    run(db, "update users set listed = 0 where name = 'Neha Gupta'");
    expect(known(e, "Riya Sharma")).toEqual([]);
    talk("Neha Gupta", "Riya Sharma");
    expect(known(e, "Riya Sharma")).toEqual(["Neha Gupta"]);
    run(db, "update roles set ends_at = '2025-06-30' where user_id = ?", id("Riya Sharma"));
    run(db, "delete from talks");
    expect(known(e, "Neha Gupta")).toEqual([]);
    run(db, "update roles set ends_at = null where user_id = ?", id("Riya Sharma"));
    expect(known(e, "Neha Gupta")).toEqual(["Riya Sharma"]);
    run(db, "update users set suspended = 1 where name = 'Riya Sharma'");
    expect(known(e, "Neha Gupta")).toEqual([]);
  });
  it("leave out anyone blocked, by either side", () => {
    const e = running(["Neha Gupta", "Riya Sharma"]);
    run(db, "insert into blocks (user_id, blocked_id) values (?, ?)", id("Neha Gupta"), id("Riya Sharma"));
    expect(known(e, "Neha Gupta")).toEqual([]);
    expect(known(e, "Riya Sharma")).toEqual([]);
  });
});

describe("calendar file", () => {
  const file = (over = {}) => icsFile({ ...getEvent(db, 1, null)!, ...over }, new Date("2026-12-24T06:10:00.123Z"));
  it("changes IST to UTC, also across midnight, and keeps one id for the event", () => {
    const text = file({ starts_at: "2027-02-26T01:00", ends_at: "2027-02-26T17:30" });
    for (const line of ["UID:event-1@student-connect", "DTSTAMP:20261224T061000Z", "DTSTART:20270225T193000Z", "DTEND:20270226T120000Z", "STATUS:CONFIRMED"]) expect(text).toContain(`\r\n${line}\r\n`);
    expect(file({ status: "cancelled" })).toContain("\r\nSTATUS:CANCELLED\r\n");
    expect(file({ status: "cancelled" })).toContain("UID:event-1@student-connect");
  });
  it("escapes text so nobody can add their own lines", () => {
    const text = file({ title: "Rock, pop; folk\\jazz", about: "Line one\r\nBEGIN:VALARM\nEnd\u0007" });
    expect(text).toContain("SUMMARY:Rock\\, pop\\; folk\\\\jazz\r\n");
    expect(text).toContain("DESCRIPTION:Line one\\nBEGIN:VALARM\\nEnd\r\n");
  });
  it("folds at 75 bytes without cutting a letter, and uses only CRLF", () => {
    const about = "स्वरांजलि का कार्यक्रम, सब आइए। ".repeat(20).trim(), text = file({ about });
    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    expect(text.replace(/\r\n /g, "")).toContain("DESCRIPTION:" + about.replace(/,/g, "\\,"));
  });
});

describe("reminder on the day", () => {
  const reminders = (name: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? and text like 'Today:%'", id(name)).map(n => n.text);
  it("comes once, only to people who are going", () => {
    const e = running(["Riya Sharma"], todayIST() + "T00:05");
    run(db, "update events set venue = 'Main ground' where id = ?", e);
    for (const name of ["Riya Sharma", "Riya Sharma", "Arjun Verma"]) remindToday(db, who(name));
    remindToday(db, null);
    expect(reminders("Riya Sharma")).toEqual(["Today: Drone demo, 12:05 am, Main ground"]);
    expect(reminders("Arjun Verma")).toEqual([]);
  });
  it("does not come for cancelled events, other days, or events that are over", () => {
    run(db, "update events set status = 'cancelled' where id = ?", running(["Riya Sharma"]));
    running(["Riya Sharma"], tomorrow + "T10:00");
    running(["Riya Sharma"], todayIST() + "T00:00", todayIST() + "T00:00");
    remindToday(db, who("Riya Sharma"));
    expect(reminders("Riya Sharma")).toEqual([]);
  });
});

describe("changing an event", () => {
  const alerts = (name: string, like: string) => all<{ text: string }>(db, "select text from notifications where user_id = ? and text like ? order by id", who(name).user.id, like).map(n => n.text);
  /** A Robotics event that the council approved, with Riya going. */
  const open = (over = {}) => {
    const id = createEvent(db, who("Dev Mishra"), event(over));
    decideEvent(db, who("Mohit Saxena"), { id, decision: "yes", anyway: "1" });
    toggleGoing(db, who("Riya Sharma"), id, true);
    return id;
  };
  it("is refused for students, other clubs and other wings, and once the event is cancelled or has begun", () => {
    const id = open();
    for (const name of ["Riya Sharma", "Neha Gupta", "Aditi Rao", "Sana Ali", "Pooja Yadav"]) expect(() => editEvent(db, who(name), id, event({ venue: "Lawn" })), name).toThrow(/cannot change/);
    run(db, "update events set starts_at = ? where id = ?", addDays(todayIST(), -1) + "T10:00", id);
    expect(() => editEvent(db, who("Dev Mishra"), id, event())).toThrow(/cannot change/);
    const other = open();
    cancelEvent(db, who("Dev Mishra"), other);
    expect(() => editEvent(db, who("Dev Mishra"), other, event())).toThrow(/cannot change/);
  });
  it("a coordinator's change waits: people see the approved version until the council agrees", () => {
    const id = open();
    editEvent(db, who("Dev Mishra"), id, event({ title: "Something else", venue: "Lawn" }));
    expect(getEvent(db, id, null)).toMatchObject({ title: "Drone demo", venue: "Main ground", status: "approved" });
    expect(alerts("Riya Sharma", "Changed:%")).toEqual([]);
    const shown = pendingEvents(db, who("Mohit Saxena")).find(e => e.id === id)!;
    expect(shown).toMatchObject({ title: "Something else", venue: "Lawn", changed: ["title", "venue"], sender: "Dev Mishra" });
    expect(() => decideEvent(db, who("Aditi Rao"), { id, decision: "yes", edits: shown.edits })).toThrow();
    decideEvent(db, who("Mohit Saxena"), { id, decision: "yes", edits: shown.edits });
    expect(getEvent(db, id, null)).toMatchObject({ title: "Something else", venue: "Lawn", status: "approved", changes: "" });
    expect(alerts("Riya Sharma", "Changed:%")).toHaveLength(1);
    expect(all(db, "select action from audit_log where target = ? order by id", `event ${id}`).map(a => (a as { action: string }).action)).toEqual(["Created event", "Approved event", "Asked to change event", "Approved event change"]);
  });
  it("sent back, the event stays public as it was and only the sender is told", () => {
    const id = open();
    editEvent(db, who("Dev Mishra"), id, event({ venue: "Lawn" }));
    decideEvent(db, who("Mohit Saxena"), { id, decision: "no", note: "The lawn is taken.", edits: 1 });
    expect(getEvent(db, id, null)).toMatchObject({ venue: "Main ground", status: "approved", changes: "", decision_note: "" });
    expect(alerts("Dev Mishra", "The change to%")).toEqual(["The change to Drone demo was sent back. Note: The lawn is taken."]);
    expect(alerts("Riya Sharma", "%change%")).toEqual([]);
  });
  it("nobody approves a version they have not read, or a change they made", () => {
    const id = createEvent(db, who("Dev Mishra"), event());
    editEvent(db, who("Dev Mishra"), id, event({ about: "We race three drones indoors." }));
    expect(() => decideEvent(db, who("Mohit Saxena"), { id, decision: "yes" })).toThrow(/changed while you were reading/);
    expect(() => decideEvent(db, who("Mohit Saxena"), { id, decision: "yes", edits: 0 })).toThrow(/changed while you were reading/);
    const own = createEvent(db, who("Tara Srivastava"), event({ club: "" }));
    editEvent(db, who("Mohit Saxena"), own, event({ venue: "Lawn" }));
    expect(getEvent(db, own, null)!.venue).toBe("Main ground");
    expect(() => decideEvent(db, who("Mohit Saxena"), { id: own, decision: "yes", edits: 1 })).toThrow(/You made this change/);
  });
  it("the General Secretary's change is live at once, tells people who are going, and clears a wrong reminder", () => {
    const id = createEvent(db, who("Tara Srivastava"), event({ club: "" })), riya = who("Riya Sharma");
    toggleGoing(db, riya, id, true);
    run(db, "insert into notifications (user_id, text, link) values (?, 'Today: Drone demo, 5:00 pm, Main ground', ?)", riya.user.id, `/events/${id}`);
    expect(editEvent(db, who("Tara Srivastava"), id, event({ club: "", from: "18:00" }))).toMatch(/has been told/);
    expect(getEvent(db, id, null)!.starts_at).toBe(`${tomorrow}T18:00`);
    expect(alerts("Riya Sharma", "Today:%")).toEqual([]);
    expect(alerts("Riya Sharma", "Changed:%")).toHaveLength(1);
    expect(editEvent(db, who("Tara Srivastava"), id, event({ club: "", from: "18:00", about: "Bring your own drone if you can." }))).toBe("Event changed.");
    expect(alerts("Riya Sharma", "Changed:%")).toHaveLength(1);
  });
  it("an event that was sent back can be fixed and sent again", () => {
    const id = createEvent(db, who("Dev Mishra"), event());
    decideEvent(db, who("Mohit Saxena"), { id, decision: "no", note: "Which ground?" });
    editEvent(db, who("Dev Mishra"), id, event({ venue: "Hostel ground" }));
    expect(getEvent(db, id, null)).toMatchObject({ status: "pending", venue: "Hostel ground", decision_note: "" });
  });
  it("places never drop below the people going, saving the old version takes a change back, and the organiser stays", () => {
    const id = open();
    toggleGoing(db, who("Arjun Verma"), id, true);
    expect(() => editEvent(db, who("Dev Mishra"), id, event({ places: "1" }))).toThrow(/2 people are already going/);
    expect(editEvent(db, who("Dev Mishra"), id, event())).toMatch(/Nothing is different/);
    editEvent(db, who("Dev Mishra"), id, event({ venue: "Lawn", club: "sargam" }));
    expect(getEvent(db, id, null)!.club_slug).toBe("robotics");
    expect(editEvent(db, who("Dev Mishra"), id, event())).toMatch(/taken back/);
    expect(pendingEvents(db, who("Mohit Saxena")).some(e => e.id === id)).toBe(false);
    expect(icsFile(getEvent(db, id, null)!)).toContain("SEQUENCE:2");
  });
});
