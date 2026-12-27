import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { migrate } from "./migrations";
import { SCHEMA } from "./schema";
import { seed } from "./seed";
import { showAt, type Topic } from "./topics";

/** The address of a deleted account ends like this. Such an account never opens again. */
export const DELETED = "@deleted.invalid";
export type DB = DatabaseSync;

export function openDb(file: string): DB {
  const db = new DatabaseSync(file);
  db.exec("pragma foreign_keys = on;");
  if (file !== ":memory:") db.exec("pragma journal_mode = wal;");
  db.exec(SCHEMA);
  const fresh = !db.prepare("select 1 from users limit 1").get();
  migrate(db, fresh);
  if (fresh) seed(db);
  return db;
}

export const DATA_DIR = process.env.SC_DATA_DIR ?? path.join(process.cwd(), "data");

// One connection per server process; survives hot reload in development.
const g = globalThis as unknown as { __scDb?: DB };

export function getDb(): DB {
  if (!g.__scDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    g.__scDb = openDb(path.join(DATA_DIR, "student-connect.db"));
  }
  return g.__scDb;
}

// Rows are copied to plain objects, because React refuses to send SQLite's own row objects to the browser.
export function all<T>(db: DB, sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params).map(row => ({ ...row })) as T[];
}
export function one<T>(db: DB, sql: string, ...params: SQLInputValue[]): T | undefined {
  const row = db.prepare(sql).get(...params);
  return row && ({ ...row } as T);
}
export function run(db: DB, sql: string, ...params: SQLInputValue[]) {
  return db.prepare(sql).run(...params);
}

export function audit(db: DB, actorId: number | null, action: string, target: string, detail = "") {
  run(db, "insert into audit_log (actor_id, action, target, detail) values (?, ?, ?, ?)", actorId, action, target, detail);
}

/** `topic` is only for news. The person can have that once a day or not at all, and in exam mode it waits. Everything else shows at once. */
export function notify(db: DB, userId: number, text: string, link = "/", topic?: Topic) {
  const u = topic && one<Pick<User, "alerts" | "exam_until">>(db, "select alerts, exam_until from users where id = ?", userId), at = u && topic ? showAt(u, topic) : null;
  if (at !== undefined) run(db, "insert into notifications (user_id, text, link, topic, show_at) values (?, ?, ?, ?, ?)", userId, text, link, topic ?? "", at);
}

export type User = {
  id: number; name: string; email: string; password_hash: string | null; kind: "student" | "alumni"; year: number | null;
  branch: string; passout_year: number | null; bio: string; headline: string; interests: string; can_help: string;
  phone: string; email_ok: number; city: string; birthday: string; privacy: string; asks_from: "everyone" | "same" | "nobody"; terms_at: string; women: "" | "asked" | "yes"; wished_year: number; /** Steps of the first-day guide that this person passed over, with commas between. "all" hides it. */ guide: string; /** The last day of exam mode, and of the tests for which this person said no to it. */ exam_until: string; exam_no: string; /** Which news this person wants, as JSON. Read it with wantsOf. */ alerts: string; listed: number; verified: number; suspended: number; created_at: string;
};
export type Role = {
  id: number; user_id: number;
  role: "member" | "core" | "coordinator" | "joint_secretary" | "general_secretary" | "admin" | "mess_secretary" | "mess_member" | "class_rep";
  club_id: number | null; wing: string | null; hostel_id: number | null; branch: string | null; year: number | null; can: string; title: string | null; starts_at: string; ends_at: string | null;
};
export type Club = {
  id: number; slug: string; name: string; kind: string; tagline: string; about: string; palette: string; texture: string;
  instagram: string; website: string; how_to_join: string; source: string; wing: string; status: "pending" | "active" | "rejected";
  proposed_by: number | null; proposal_note: string; decided_by: number | null; created_at: string;
};
export type Audition = {
  id: number; club_id: number; title: string; about: string; roles: string; questions: string;
  /** JSON, read with formOf, roundsOf and list in auditions.ts. */
  form: string; rounds: string; criteria: string; years: string;
  prepare: string; results_on: string; places: number | null; draft: number;
  closes_on: string; status: "open" | "closed"; created_by: number | null; created_at: string;
};
export type Application = {
  id: number; audition_id: number; user_id: number; role: string; role2: string; answers: string;
  stage: "applied" | "shortlisted" | "audition" | "waitlisted" | "selected" | "not_selected" | "withdrawn";
  /** Counts from 1. */
  round: number; slot: string; slot_id: number | null; came: number | null; decision: "" | "selected" | "waitlisted" | "not_selected"; decision_note: string; note_to_applicant: string; created_at: string; updated_at: string;
};
export type Event = {
  id: number; club_id: number | null; title: string; about: string; starts_at: string; ends_at: string; venue: string;
  status: "pending" | "approved" | "rejected" | "cancelled"; created_by: number; decided_by: number | null;
  decision_note: string; places: number | null; kind: string; wing: string | null; fest_id: number | null; created_at: string;
  /** A new version as JSON that waits for the council, or empty. */
  changes: string; changed_by: number | null; edits: number;
};
export type Notice = {
  id: number; club_id: number | null; title: string; body: string;
  /** everyone, members, year1 to year4, alumni, branch:CSE, class:CSE:2 or hostel:3 */
  audience: string;
  urgent: number; created_by: number; created_at: string;
};
export type Channel = {
  id: number; slug: string; name: string; about: string;
  kind: "campus" | "year" | "alumni" | "club_open" | "club_members" | "talk" | "group" | "plan" | "branch" | "class" | "hostel";
  club_id: number | null; year: number | null; branch: string | null; hostel_id: number | null;
};
export type Talk = { channel_id: number; from_id: number; to_id: number; status: "pending" | "accepted" | "declined"; created_at: string };
export type Message = { id: number; channel_id: number; user_id: number; body: string; hidden: number; reply_to: number | null; created_at: string };
export type Team = {
  id: number; title: string; about: string; kind: "Project" | "Hackathon" | "Study" | "Sports" | "Event" | "Other"; places: number; closes_on: string;
  status: "open" | "closed" | "removed"; created_by: number; channel_id: number; skills: string; created_at: string;
};
export type TeamMember = { team_id: number; user_id: number; status: "asked" | "in" | "declined" | "left"; note: string; created_at: string };
export type Plan = {
  id: number; kind: "journey" | "outing"; type: string; title: string; about: string; from_place: string; to_place: string; on_date: string; at_time: string;
  transport: string; number: string; places: number | null; audience: string; join_by: "open" | "ask"; women_only: number; meet: string; cost: string; status: "open" | "closed" | "removed"; created_by: number; channel_id: number; created_at: string;
};
export type PlanMember = { plan_id: number; user_id: number; status: "asked" | "in" | "declined" | "left"; note: string; created_at: string };
export type Moment = { id: number; user_id: number; body: string; photo: string | null; photo_w: number | null; photo_h: number | null; photo_alt: string; audience: string; created_at: string; expires_at: string };
export type Hostel = { id: number; slug: string; name: string; for_whom: "girls" | "boys" | "unknown"; about: string; mess_note: string; mess_times: string; rules: string };
export type HostelMember = { user_id: number; hostel_id: number; status: "asked" | "in" | "declined" | "left"; decided_by: number | null; until: string | null; created_at: string };
export type HostelIssue = { id: number; hostel_id: number; user_id: number; kind: string; place: string; text: string; status: "open" | "working" | "done"; reply: string; created_at: string; updated_at: string };
export type ClassItem = { id: number; branch: string; year: number; kind: string; title: string; note: string; due_on: string; due_time: string; created_by: number; created_at: string };
export type Fest = {
  id: number; slug: string; name: string; tagline: string; about: string; wing: string; palette: string; texture: string; starts_on: string | null; ends_on: string | null;
  status: string; website: string; instagram: string; month: string; source: string; passes: number; alert: string; alert_at: string | null;
};
export type Match = {
  id: number; sport: string; title: string; stage: string; fest_id: number | null; side_a: string; side_b: string; score_a: string; score_b: string; winner: "" | "a" | "b" | "draw"; note: string;
  starts_at: string; venue: string; status: "planned" | "live" | "done" | "cancelled"; created_by: number; updated_at: string;
};
export type AuditionSlot = { id: number; audition_id: number; starts_at: string; ends_at: string; venue: string; places: number; round: number };
export type Listing = {
  id: number; user_id: number; kind: "lost" | "found" | "give" | "lend" | "sell" | "want"; title: string; about: string; place: string; price: number | null;
  photo: string | null; photo_w: number | null; photo_h: number | null; photo_alt: string; status: "open" | "done" | "removed"; created_at: string;
};
export type Placement = {
  id: number; user_id: number; kind: "job" | "intern"; company: string; role: string; year: number; /** Rupees: a year for a job, a month for an internship. */ pay: number | null;
  way: "campus" | "off" | "ppo" | "referral"; rounds: string; tips: string; status: "open" | "removed"; created_at: string;
};
export type Post = {
  id: number; club_id: number; author_id: number; body: string; photo: string | null; photo_w: number | null; photo_h: number | null; photo_alt: string; hidden: number; created_at: string;
};
export type Paper = {
  id: number; subject: string; branch: string; semester: number; exam_type: string; year: number;
  file_name: string | null; size_bytes: number; status: "pending" | "approved" | "rejected";
  uploaded_by: number; reviewed_by: number | null; review_note: string; created_at: string;
};
