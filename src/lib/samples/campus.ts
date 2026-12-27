import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "../format";
import type { Insert } from "./insert";

// Made-up data only: matches, fests and class work. Runs once, on an empty database.
export function sampleCampus(ins: Insert, db: DatabaseSync) {
  const day = (n: number) => addDays(todayIST(), n);
  const who = (name: string) => (db.prepare("select id from users where name = ?").get(name) as { id: number }).id;
  const fest = (slug: string) => (db.prepare("select id from fests where slug = ?").get(slug) as { id: number }).id;

  const rep = who("Harsh Pandey");
  const item = (kind: string, title: string, days: number, time = "", note = "") => ins("insert into class_items (branch, year, kind, title, note, due_on, due_time, created_by) values ('CSE', 2, ?,?,?,?,?,?)", kind, title, note, day(days), time, rep);
  item("Assignment", "[Sample] Data Structures, sheet 3", 2, "17:00", "Submit on paper to the class representative.");
  item("CT2", "[Sample] Mathematics", 6, "10:00", "Units 3 and 4. [Room to confirm]");
  item("Lab", "[Sample] Digital Electronics file check", 11);
  item("CT1", "[Sample] Python Programming", -5, "10:00");
  ins("insert into notices (title, body, audience, created_by) values ('[Sample] Bring your lab file on Monday', 'The teacher will sign all the files in one go.', 'class:CSE:2', ?)", rep);

  const gs = who("Vikram Chauhan");
  const match = (sport: string, title: string, a: string, b: string, days: number, time: string, status = "planned", score = ["", ""], winner = "", note = "", stage = "") =>
    ins("insert into matches (sport, title, stage, side_a, side_b, score_a, score_b, winner, note, starts_at, venue, status, created_by) values (?,?,?,?,?,?,?,?,?,?,'[Ground to confirm]',?,?)", sport, title, stage, a, b, score[0], score[1], winner, note, `${day(days)}T${time}`, status, gs);
  match("Cricket", "[Sample] Practice league", "Blue team", "Red team", 0, "00:05", "live", ["142/6", "88/3"], "", "Red team need 55 more from 42 balls");
  match("Football", "[Sample] Friendly match", "Green team", "Yellow team", 2, "16:30");
  match("Badminton", "[Sample] Doubles evening", "Blue team", "Green team", 5, "18:00", "planned", ["", ""], "", "", "Semi-final");
  match("Volleyball", "[Sample] Practice league", "Red team", "Yellow team", -3, "17:00", "done", ["3", "1"], "a", "25-19, 22-25, 25-20, 25-17");

  ins("insert into fest_helpers (fest_id, user_id, area, note, status) values (?, ?, 'stage', '[Sample] I helped with lights in school.', 'asked'), (?, ?, 'photography', '', 'in')", fest("utsav"), who("Arjun Verma"), fest("utsav"), who("Kavya Nair"));
  ins(`insert into events (club_id, wing, fest_id, title, about, starts_at, ends_at, venue, status, created_by, decided_by, kind, places) values (null, 'cultural', ?, '[Sample] Utsav volunteers meet',
    'For everyone who wants to help with the fest. We split into small teams and answer questions.', ?, ?, '[Venue to confirm]', 'approved', ?, ?, 'Meeting', 40)`, fest("utsav"), `${day(1)}T16:00`, `${day(1)}T17:00`, who("Aditi Rao"), who("Aditi Rao"));
  ins("update events set kind = 'Performance', places = 60 where title = '[Sample] Winter open mic'");
  ins("update events set kind = 'Workshop', places = 25 where title = '[Sample] Line follower workshop'");
}
