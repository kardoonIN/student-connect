import { z } from "zod";
import { allow, parse } from "./act";
import { classDesk } from "./class";
import { setFollow } from "./clubs";
import { one, run, type DB } from "./db";
import { INTERESTS } from "./options";
import { isMember, isVerified, type Viewer } from "./permissions";

/** The first-day guide. What is done comes from the account itself, so nobody is asked for something they already did elsewhere. */
export const STEPS = { interests: "What you like", city: "Your home city", clubs: "Clubs to follow", hostel: "Your hostel", class: "Your class" } as const;
export type Step = keyof typeof STEPS;
const passed = (v: Viewer) => v.user.guide.split(",").filter(Boolean);
/** These open only after the council has confirmed the account. */
const LATER: Step[] = ["hostel", "class"];

export function guide(db: DB, v: Viewer) {
  const u = v.user, over = passed(v), done: Record<Step, boolean> = {
    interests: u.interests !== "[]", city: !!u.city,
    clubs: v.roles.some(r => isMember(v, r.club_id)) || !!one(db, "select 1 from follows where user_id = ?", u.id),
    hostel: !!one(db, "select 1 from hostel_members where user_id = ? and status in ('asked', 'in')", u.id), class: false,
  };
  const steps = (Object.keys(STEPS) as Step[]).filter(k => k !== "hostel" || u.kind === "student").map(key => ({ key, done: done[key] || over.includes(key), waits: !isVerified(v) && LATER.includes(key) }));
  const next = steps.find(s => !s.done && !s.waits)?.key ?? null;
  return { steps, next, count: steps.filter(s => s.done).length, waiting: steps.some(s => s.waits && !s.done), show: !!next && !u.suspended && !over.includes("all") };
}

export function passOver(db: DB, v: Viewer, step: string): string {
  allow(step === "all" || Object.hasOwn(STEPS, step), "Choose a step.");
  run(db, "update users set guide = ? where id = ?", [...new Set([...passed(v), step])].join(","), v.user.id);
  return step === "all" ? "Hidden. You can finish the rest on your own page." : "Skipped.";
}

export function saveInterests(db: DB, v: Viewer, form: FormData): string {
  allow(!v.user.suspended, "Your account is suspended. Please speak to the student council.");
  const list = parse(z.object({ interests: z.array(z.enum(INTERESTS)).min(1, "Choose at least one, or skip this step.").max(6, "Choose up to 6 interests.") }), { interests: form.getAll("interests") }).interests;
  run(db, "update users set interests = ? where id = ?", JSON.stringify(list), v.user.id);
  return "Saved.";
}

export function followClubs(db: DB, v: Viewer, form: FormData): string {
  const clubs = form.getAll("club");
  allow(clubs.length > 0, "Choose at least one club, or skip this step.");
  for (const club of clubs) setFollow(db, v, { club, follow: "1" });
  return "Saved.";
}

/** The chat where this person meets people first. */
export const firstChat = (db: DB, v: Viewer) => v.user.kind === "alumni" ? "alumni" : classDesk(db, v).chat ?? "general";
