import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { SPORTS } from "../college/campus";
import { all, audit, one, run, type DB, type Match } from "./db";
import { addDays, nowIST, todayIST } from "./format";
import { canRunMatches, type Viewer } from "./permissions";

type Input = FormData | Record<string, unknown>;
const Id = z.coerce.number().int();
export type Side = "a" | "b";
export type MatchRow = Match & { fest: string | null; fest_slug: string | null };
const ROWS = "select m.*, f.name fest, f.slug fest_slug from matches m left join fests f on f.id = m.fest_id";

/** Points a game gives at one go, for the big buttons at the ground. Other games count by one. */
const STEPS: Record<string, number[]> = { Cricket: [1, 2, 4, 6], Basketball: [1, 2, 3], Kabaddi: [1, 2] };
export const stepsOf = (sport: string) => STEPS[sport] ?? [1];

// Matches are public, like a board at the ground.
export const liveMatches = (db: DB) => all<MatchRow>(db, `${ROWS} where m.status = 'live' order by m.starts_at, m.id`);
/** Planned matches. One whose time has passed stays for a day, in case nobody pressed start. */
export const comingMatches = (db: DB) => all<MatchRow>(db, `${ROWS} where m.status = 'planned' and m.starts_at >= ? order by m.starts_at, m.id limit 60`, addDays(todayIST(), -1));
// shortcut: shows the 30 newest results, add a page by fest or year when there are more than that.
export const results = (db: DB) => all<MatchRow>(db, `${ROWS} where m.status = 'done' order by m.starts_at desc, m.id desc limit 30`);
export const festMatches = (db: DB, festId: number) => all<MatchRow>(db, `${ROWS} where m.fest_id = ? and m.status != 'cancelled' and m.starts_at >= ? order by m.status = 'live' desc, m.starts_at limit 60`, festId, addDays(todayIST(), -60));
export const matchById = (db: DB, id: number) => Number.isSafeInteger(id) ? one<MatchRow>(db, `${ROWS} where m.id = ?`, id) : undefined;

/** Adds to the first number of a score and keeps the rest: "142/6" and 4 make "146/6". */
export const addTo = (score: string, by: number) => { const m = /^(\d+)(.*)$/.exec(score || "0"); return m && `${Math.max(Number(m[1]) + by, 0)}${m[2]}`; };
/** "142/6" becomes "142/7". */
export const wicket = (score: string) => { const m = /^(\d+)(?:\/(\d+))?(.*)$/.exec(score || "0"); return m && `${m[1]}/${Math.min(Number(m[2] ?? 0) + 1, 10)}${m[3]}`; };

const NOT_YOU = "Only the sports council can do this.";
function own(db: DB, v: Viewer, id: number) {
  allow(canRunMatches(v), NOT_YOU);
  const m = matchById(db, id);
  if (!m) throw new UserError("This match does not exist.");
  return m;
}

const word = (what: string, max: number) => z.string(what).trim().max(max, `Keep it under ${max} characters.`);
const Details = z.object({
  id: Id.optional(),
  sport: z.enum(SPORTS, "Choose the game."),
  side_a: word("Write both sides.", 30).min(1, "Write both sides."),
  side_b: word("Write both sides.", 30).min(1, "Write both sides."),
  title: word("", 80).default(""), stage: word("", 40).default(""), venue: word("", 60).default(""),
  day: z.iso.date("Choose the date."), at: z.iso.time("Choose the start time."),
  fest: z.string().default(""),
}).refine(d => d.side_a.toLowerCase() !== d.side_b.toLowerCase(), "The two sides need different names.");
/** Adds a match, or changes the details of the one with this id. */
export function saveMatch(db: DB, v: Viewer, input: Input): number {
  allow(canRunMatches(v), NOT_YOU);
  const d = parse(Details, input), old = d.id ? own(db, v, d.id) : undefined;
  allow(d.day >= addDays(todayIST(), -7) || d.day === old?.starts_at.slice(0, 10), "Choose a date from last week on.");
  allow(d.day <= addDays(todayIST(), 366), "Choose a date within the next year.");
  const fest = d.fest ? one<{ id: number }>(db, "select id from fests where slug = ?", d.fest) : null;
  if (fest === undefined) throw new UserError("Choose a fest from the list.");
  const row = [d.sport, d.title, d.stage, fest?.id ?? null, d.side_a, d.side_b, `${d.day}T${d.at.slice(0, 5)}`, d.venue || "[Ground to confirm]"];
  if (old) {
    run(db, "update matches set sport = ?, title = ?, stage = ?, fest_id = ?, side_a = ?, side_b = ?, starts_at = ?, venue = ?, updated_at = datetime('now') where id = ?", ...row, old.id);
    return old.id;
  }
  const id = Number(run(db, "insert into matches (sport, title, stage, fest_id, side_a, side_b, starts_at, venue, created_by) values (?,?,?,?,?,?,?,?,?)", ...row, v.user.id).lastInsertRowid);
  audit(db, v.user.id, "Added match", `match ${id}`, `${d.sport}: ${d.side_a} v ${d.side_b}`);
  return id;
}

const setScores = (db: DB, id: number, a: string, b: string) => run(db, "update matches set score_a = ?, score_b = ?, updated_at = datetime('now') where id = ?", a, b, id);
/** One tap at the ground. It adds to the stored score, so two people scoring at once do not undo each other. */
export function tapScore(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, side: z.enum(["a", "b"]), by: z.union([z.literal("wicket"), z.coerce.number().int()]) }), input), m = own(db, v, d.id);
  if (m.status !== "live") throw new UserError("Start the match first.");
  allow(d.by === "wicket" ? m.sport === "Cricket" : d.by === -1 || stepsOf(m.sport).includes(d.by), "This score does not fit the game.");
  const was = d.side === "a" ? m.score_a : m.score_b, now = d.by === "wicket" ? wicket(was) : addTo(was, d.by);
  if (now === null) throw new UserError("Type this score instead, because it does not start with a number.");
  setScores(db, m.id, d.side === "a" ? now : m.score_a, d.side === "b" ? now : m.score_b);
  return `${d.side === "a" ? m.side_a : m.side_b}: ${now}`;
}
export function typeScore(db: DB, v: Viewer, input: Input): string {
  const score = z.string().trim().max(14, "Keep each score under 14 characters, like 142/6.").default("");
  const d = parse(z.object({ id: Id, score_a: score, score_b: score, note: z.string().trim().max(120, "Keep the note under 120 characters.").default("") }), input), m = own(db, v, d.id);
  if (m.status !== "live" && m.status !== "done") throw new UserError("Start the match first.");
  setScores(db, m.id, d.score_a, d.score_b);
  run(db, "update matches set note = ? where id = ?", d.note, m.id);
  if (m.status === "done") audit(db, v.user.id, "Corrected result", `match ${m.id}`, `${m.side_a} ${d.score_a}, ${m.side_b} ${d.score_b}`);
  return "Score saved.";
}

const NEXT: Record<Match["status"], Match["status"][]> = { planned: ["live", "cancelled"], live: ["done", "planned"], done: ["live"], cancelled: ["planned"] };
export function moveMatch(db: DB, v: Viewer, input: Input): string {
  const d = parse(z.object({ id: Id, to: z.enum(["planned", "live", "done", "cancelled"]), winner: z.enum(["", "a", "b", "draw"]).default("") }), input), m = own(db, v, d.id);
  if (!NEXT[m.status].includes(d.to)) throw new UserError("Someone has already changed this match. Look at it again.");
  allow(d.to !== "done" || !!d.winner, "Choose who won, or that it was a draw.");
  run(db, "update matches set status = ?, winner = ?, updated_at = datetime('now') where id = ?", d.to, d.to === "done" ? d.winner : "", m.id);
  if (d.to === "live" && !m.score_a && !m.score_b) setScores(db, m.id, "0", "0");
  const won = d.winner === "draw" ? "Draw" : `${d.winner === "a" ? m.side_a : m.side_b} won`;
  if (d.to !== "live" || m.status === "done") audit(db, v.user.id, { done: "Finished match", cancelled: "Cancelled match", planned: "Put match back", live: "Opened match again" }[d.to], `match ${m.id}`, `${m.side_a} v ${m.side_b}${d.to === "done" ? `, ${won}` : ""}`);
  return { live: "The match is live.", done: `Result saved. ${won}.`, cancelled: "Match cancelled.", planned: "The match is back in the list of coming matches." }[d.to];
}
export const isLate = (m: Pick<Match, "status" | "starts_at">) => m.status === "planned" && m.starts_at < nowIST();
