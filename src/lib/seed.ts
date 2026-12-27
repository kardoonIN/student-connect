import type { DatabaseSync } from "node:sqlite";
import { complete, TEMPLATES } from "./audition-kit";
import { setUpCampus } from "./campus-setup";
import { applyClubFacts } from "./club-facts";
import { samplePeople } from "./samples/people";
import { sampleClubs } from "./samples/clubs";
import { sampleHostels } from "./samples/hostels";
import { samplePlans } from "./samples/plans";
import { sampleCampus } from "./samples/campus";
import { sampleStudy } from "./samples/study";
import { addDays, longDate, todayIST } from "./format";
import type { Insert } from "./samples/insert";

// Made-up people only. Clubs come from club-facts.ts.
const PEOPLE: [name: string, kind: "student" | "alumni", year: number | null, branch: string, verified: number][] = [
  ["Aditi Rao", "student", 4, "CSE", 1],        // 1 General Secretary, Arts and Cultural
  ["Mohit Saxena", "student", 3, "ECE", 1],     // 2 Joint Secretary, Technical
  ["Sana Ali", "student", 3, "ME", 1],          // 3 Joint Secretary, Arts and Cultural
  ["Dev Mishra", "student", 3, "CSE", 1],       // 4 Robotics coordinator
  ["Neha Gupta", "student", 3, "CSE", 1],       // 5 Sargam coordinator
  ["Riya Sharma", "student", 2, "CSE", 1],      // 6 Sargam member
  ["Arjun Verma", "student", 1, "ECE", 1],      // 7 first year
  ["Karan Singh", "alumni", null, "EE", 1],     // 8 alumni
  ["Pooja Yadav", "student", 1, "CHE", 0],      // 9 waiting for verification
  ["Platform Admin", "student", 4, "CSE", 1],   // 10 admin
  ["Vikram Chauhan", "student", 4, "ME", 1],    // 11 General Secretary, Sports
  ["Tara Srivastava", "student", 4, "ECE", 1],  // 12 General Secretary, Technical, Literary and Management
  ["Harsh Pandey", "student", 2, "CSE", 1],     // 13 class representative, CSE second year
  ["Meera Joshi", "student", 3, "CSE-AI", 1],   // 14 secretary of a girls' hostel
  ["Rohan Das", "student", 3, "CE", 1],         // 15 secretary of a boys' hostel
  ["Farhan Khan", "student", 2, "EE", 1],       // 16 mess member of the same boys' hostel
  ["Kavya Nair", "student", 2, "ECE", 1],       // 17 Robotics core team
  ["Nikhil Bansal", "student", 1, "MBA", 1],    // 18 MBA first year
];

export function seed(db: DatabaseSync) {
  const ins: Insert = (sql, ...p) => db.prepare(sql).run(...p);
  db.exec("begin");
  applyClubFacts(db);
  for (const [name, kind, year, branch, verified] of PEOPLE) {
    const email = name.toLowerCase().replace(/[^a-z]+/g, ".") + "@sample.test";
    ins("insert into users (name, email, kind, year, branch, passout_year, verified, listed) values (?,?,?,?,?,?,?,1)",
      name, email, kind, year, branch, kind === "alumni" ? 2024 : null, verified);
  }
  const club = (slug: string) => (db.prepare("select id from clubs where slug = ?").get(slug) as { id: number }).id;
  const robotics = club("robotics"), sargam = club("sargam");

  ins("insert into roles (user_id, role, wing, title) values (1, 'general_secretary', 'cultural', 'General Secretary')");
  ins("insert into roles (user_id, role, wing, title) values (11, 'general_secretary', 'sports', 'General Secretary')");
  ins("insert into roles (user_id, role, wing, title) values (12, 'general_secretary', 'technical', 'General Secretary')");
  ins("insert into roles (user_id, role, wing, title) values (2, 'joint_secretary', 'technical', 'Joint Secretary')");
  ins("insert into roles (user_id, role, wing, title) values (3, 'joint_secretary', 'cultural', 'Joint Secretary')");
  ins("insert into roles (user_id, role, branch, year, title) values (13, 'class_rep', 'CSE', 2, 'Class representative')");
  ins("insert into roles (user_id, role, club_id, can, title) values (17, 'core', ?, ?, 'Core team')", robotics, JSON.stringify(["auditions", "posts"]));
  ins("insert into roles (user_id, role, club_id, title) values (4, 'coordinator', ?, 'Coordinator')", robotics);
  ins("insert into roles (user_id, role, club_id, title) values (5, 'coordinator', ?, 'Coordinator')", sargam);
  ins("insert into roles (user_id, role, club_id, title) values (6, 'member', ?, 'Member')", sargam);
  ins("insert into roles (user_id, role, title) values (10, 'admin', 'Platform admin')");
  // An expired role, to prove that ended roles give no power.
  ins("insert into roles (user_id, role, club_id, title, ends_at) values (7, 'coordinator', ?, 'Coordinator', '2025-06-30')", robotics);

  const about = (id: number, headline: string, interests: string[], help = "") => ins("update users set headline = ?, interests = ?, can_help = ? where id = ?", headline, JSON.stringify(interests), help, id);
  about(4, "Builds drones", ["Robotics", "Coding"], "First Arduino project, choosing parts, line followers");
  about(5, "Sings Hindustani classical", ["Music", "Writing"], "Getting ready for music auditions");
  about(6, "Guitar and data structures", ["Music", "Coding"]);
  about(7, "New here, wants to build things", ["Robotics", "Gaming", "Photography"]);
  about(8, "[Company to confirm]", ["Coding", "Placements"], "Placement interviews, CV checks");

  ins("insert into follows (user_id, club_id) values (6, ?), (7, ?)", sargam, robotics);

  const today = todayIST();
  const day = (n: number) => addDays(today, n);
  const audition = (club: number, kit: string, title: string, about: string, roles: string[], closes: number, by: number) => {
    const t = TEMPLATES.find(t => t.id === kit)!;
    ins("insert into auditions (club_id, title, about, prepare, roles, form, rounds, criteria, closes_on, results_on, created_by) values (?,?,?,?,?,?,?,?,?,?,?)", club, title, about, t.prepare, JSON.stringify(roles),
      JSON.stringify(t.form.map((q, i) => complete(q, `q${i}`))), JSON.stringify(t.rounds), JSON.stringify(t.criteria), day(closes), day(closes + 14), by);
  };
  audition(sargam, "music", "[Sample] Auditions for the music team", "Sing or play an instrument? Come and show us. Beginners are welcome.", ["Vocals", "Guitar", "Keyboard", "Percussion"], 17, 5);
  audition(robotics, "build", "[Sample] Recruitment for first years", "We build line followers, arms and drones. You will learn on the job.", ["Electronics", "Programming", "Mechanical design"], 22, 4);
  ins("insert into applications (audition_id, user_id, role, role2, answers, stage) values (2, 7, 'Programming', 'Electronics', ?, 'shortlisted')",
    JSON.stringify({ q0: "A small Arduino weather station in school.", q2: "Arduino IDE, soldering iron", q3: ["Monday", "Thursday"] }));

  ins(`insert into events (club_id, title, about, starts_at, ends_at, venue, status, created_by, decided_by) values (?,?,?,?,?,?,?,?,?)`,
    sargam, "[Sample] Winter open mic", "Anyone can sign up for a five-minute slot.",
    `${day(1)}T17:30`, `${day(1)}T19:30`, "[Venue to confirm]", "approved", 5, 1);
  ins(`insert into events (club_id, title, about, starts_at, ends_at, venue, status, created_by) values (?,?,?,?,?,?,?,?)`,
    robotics, "[Sample] Line follower workshop", "Bring a laptop. Kits are provided.",
    `${day(13)}T14:00`, `${day(13)}T17:00`, "[Venue to confirm]", "pending", 4);

  ins(`insert into notices (club_id, title, body, audience, urgent, created_by) values (null,?,?,?,?,1)`,
    "[Sample] UTSAV volunteer meeting", "All volunteers, please meet the council on Monday. Bring your college ID.", "everyone", 0);
  ins(`insert into notices (club_id, title, body, audience, urgent, created_by) values (null,?,?,?,?,1)`,
    "[Sample] First years: fill the club interest form", `Tell us which clubs you want to hear from before ${longDate(day(9))}.`, "year1", 1);
  ins(`insert into notices (club_id, title, body, audience, urgent, created_by) values (?,?,?,?,?,5)`,
    sargam, "[Sample] Practice moved to Thursday", "Members only: practice this week is on Thursday at 5 pm.", "members", 0);

  const ch = (slug: string, name: string, about: string, kind: string, clubId: number | null, year: number | null) =>
    ins("insert into channels (slug, name, about, kind, club_id, year) values (?,?,?,?,?,?)", slug, name, about, kind, clubId, year);
  ch("general", "General", "Anything about campus life.", "campus", null, null);
  ch("ask-seniors", "Ask seniors", "Questions about subjects, exams and clubs. Seniors answer here.", "campus", null, null);
  ch("lost-and-found", "Lost and found", "Lost something on campus? Post it here.", "campus", null, null);
  for (const y of [1, 2, 3, 4]) ch(`year-${y}`, `${["First", "Second", "Third", "Final"][y - 1]} year`, `Only for students in year ${y}.`, "year", null, y);
  ch("alumni", "Alumni", "Alumni and current students meet here.", "alumni", null, null);
  setUpCampus(db); // After the campus chats, which come first in the list.
  const chan = (slug: string) => (db.prepare("select id from channels where slug = ?").get(slug) as { id: number }).id;
  ins("insert into messages (channel_id, user_id, body) values (?, 7, ?)", chan("ask-seniors"), "Which book is good for Engineering Mechanics?");
  ins("insert into messages (channel_id, user_id, body) values (?, 4, ?)", chan("ask-seniors"), "The class notes are enough for CT1. Solve the old papers in Study.");
  ins("insert into messages (channel_id, user_id, body) values (?, 6, ?)", chan("sargam-members"), "Is practice still on Thursday?");
  ins("insert into messages (channel_id, user_id, body) values (?, 5, ?)", chan("sargam-members"), "Yes, 5 pm. See the notice.");
  ins("insert into messages (channel_id, user_id, body) values (?, 8, ?)", chan("alumni"), "Happy to talk about placements. Ask here.");

  const papers: [string, string, number, string, number][] = [
    ["Data Structures", "CSE", 3, "End semester", 2025], ["Data Structures", "CSE", 3, "CT1", 2025],
    ["Mathematics III", "CSE", 3, "End semester", 2024], ["Digital Electronics", "ECE", 3, "End semester", 2025],
    ["Engineering Mechanics", "ME", 1, "End semester", 2024], ["Programming for Problem Solving", "CSE", 1, "CT2", 2025],
    ["Operating Systems", "CSE", 5, "End semester", 2025],
  ];
  for (const [s, b, sem, t, y] of papers)
    ins("insert into papers (subject, branch, semester, exam_type, year, status, uploaded_by, reviewed_by) values (?,?,?,?,?, 'approved', 4, 1)", s, b, sem, t, y);
  ins("insert into papers (subject, branch, semester, exam_type, year, status, uploaded_by) values ('Thermodynamics', 'ME', 3, 'End semester', 2025, 'pending', 6)");

  // Two open teams, each with its group chat.
  const team = (by: number, title: string, text: string, kind: string, places: number, closes: string) => {
    const { lastInsertRowid: c } = ins("insert into channels (slug, name, about, kind) values (?,?,?, 'group')", `group-sample-${by}`, title, "Group chat of this team.");
    const { lastInsertRowid: t } = ins("insert into teams (title, about, kind, places, closes_on, created_by, channel_id) values (?,?,?,?,?,?,?)", title, text, kind, places, closes, by, Number(c));
    ins("insert into team_members (team_id, user_id, status) values (?, ?, 'in')", Number(t), by);
  };
  team(6, "[Sample] Two people for a hackathon", "We have an idea for a bus timing app. Looking for one person who can design screens and one who knows databases.", "Hackathon", 2, day(24));
  team(7, "[Sample] Morning cricket, need a bowler", "We play near the hostels before classes. Any year can join.", "Sports", 4, day(35));

  ins("insert into posts (club_id, author_id, body) values (?, 4, ?)", robotics, "[Sample] Our lab is open every Thursday after classes. Come and see the line follower run.");
  ins("insert into posts (club_id, author_id, body) values (?, 5, ?)", sargam, "[Sample] Thank you to everyone who came to the practice session.");

  ins("insert into notifications (user_id, text, link) values (7, 'Robotics shortlisted you. Watch for your audition slot.', '/clubs/robotics/apply?a=2')");
  for (const add of [samplePeople, sampleClubs, sampleHostels, samplePlans, sampleCampus, sampleStudy]) add(ins, db);
  // As createEvent does. Without a wing, any General Secretary could decide on a club's event.
  ins("update events set wing = (select wing from clubs c where c.id = events.club_id) where wing is null");
  db.exec("commit");
}
