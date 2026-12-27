import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "../format";
import type { Insert } from "./insert";

// Made-up data only: applicants, audition times and marks. Runs once, on an empty database.
const [HARSH, FARHAN, ROHAN, KAVYA] = [13, 16, 15, 17], MUSIC = 1, ROBOTICS = 2;

export function sampleClubs(ins: Insert, db: DatabaseSync) {
  void db;
  const apply = (audition: number, user: number, role: string, answers: Record<string, string | string[]>) => Number(ins(
    "insert into applications (audition_id, user_id, role, answers) values (?, ?, ?, ?)", audition, user, role, JSON.stringify(answers)).lastInsertRowid);
  apply(MUSIC, HARSH, "Guitar", { q1: "Some, on my own", q2: "[Sample] Old Hindi film songs on an acoustic guitar.", q4: ["Tuesday", "Weekend"] });
  apply(MUSIC, ROHAN, "Vocals", { q1: "None yet, I want to learn", q2: "[Sample] I sing in the hostel corridor. I want to learn properly.", q4: ["Monday", "Thursday"] });
  const farhan = apply(ROBOTICS, FARHAN, "Electronics", { q1: "[Sample] I repaired the hostel's table fan and built a door alarm.", q3: "Soldering iron, Arduino", q4: ["Wednesday", "Friday"] });
  ins("insert into application_marks (application_id, user_id, stars, scores, note) values (?, ?, 4, ?, ?)", farhan, KAVYA,
    JSON.stringify({ Basics: 4, "Hands-on skill": 5, Teamwork: 3, Commitment: 4 }), "[Sample] Explains what went wrong and how it was fixed.");
  for (const [from, to] of [["17:00", "17:30"], ["17:35", "18:05"], ["18:10", "18:40"]])
    ins("insert into audition_slots (audition_id, starts_at, ends_at, venue, places, round) values (?, ?, ?, '[Sample] Robotics lab', 5, 1)", ROBOTICS, `${addDays(todayIST(), 3)}T${from}`, `${addDays(todayIST(), 3)}T${to}`);
}
