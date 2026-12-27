import type { DatabaseSync } from "node:sqlite";
import { todayIST } from "../format";
import type { Insert } from "./insert";

// Made-up data only: papers without a file, so nobody takes them for real ones. Runs once, on an empty database.
export function sampleStudy(ins: Insert, db: DatabaseSync) {
  const by = (name: string) => (db.prepare("select id from users where name = ?").get(name) as { id: number }).id;
  const offer = (name: string, kind: string, company: string, role: string, year: number, pay: number | null, way: string, rounds: string, tips: string) =>
    ins("insert into placements (user_id, kind, company, role, year, pay, way, rounds, tips) values (?,?,?,?,?,?,?,?,?)", by(name), kind, company, role, year, pay, way, rounds, tips);
  offer("Karan Singh", "job", "[Sample company]", "Graduate engineer trainee", 2024, 650000, "campus", "1. Online test: aptitude and basics of the branch\n2. Technical interview about my final project\n3. A short talk with HR", "Know your own project very well. Most questions came from it.");
  offer("Farhan Khan", "intern", "[Sample startup]", "Web development intern", 2026, 15000, "off", "One small task to do at home, then a call.", "");
  const last = Number(todayIST().slice(0, 4)) - 1;
  const papers: [subject: string, branch: string, semester: number, exam: string, year: number][] = [
    ["Digital Logic and Computer Organization", "CSE", 3, "CT1", last], ["Discrete Structures and Theory of Logic", "CSE", 3, "End semester", last - 1],
    ["Operating System", "CSE", 4, "CT2", last], ["Database Management System", "CSE", 5, "Makeup CT", last],
    ["Digital Logic Design", "ECE", 3, "CT1", last], ["Fluid Mechanics", "ME", 3, "End semester", last], ["Marketing Management", "MBA", 1, "CT1", last],
  ];
  for (const p of papers) ins("insert into papers (subject, branch, semester, exam_type, year, status, uploaded_by, reviewed_by) values (?,?,?,?,?, 'approved', 5, 2)", ...p);
}
