import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { visibleSql } from "./audience";
import { ACTIVE } from "./chat";
import { all, audit, one, run, type ClassItem, type DB } from "./db";
import { addDays, clock, longDate, todayIST } from "./format";
import { PROGRAMMES } from "./options";
import type { Person } from "./people";
import { inClass, isClassRep, isVerified, type Viewer } from "./permissions";
import { SUBJECTS } from "../college/subjects";

export const CLASS_KINDS = ["CT1", "CT2", "Makeup CT", "Assignment", "Lab", "Other"] as const;
type Input = FormData | Record<string, unknown>;

/** In a class right now: a confirmed student. Alumni and unconfirmed people are in none. */
export const hasClass = (v: Viewer | null): v is Viewer => isVerified(v) && inClass(v, v.user.branch, v.user.year);
export const isMyRep = (v: Viewer | null) => hasClass(v) && isClassRep(v, v.user.branch, v.user.year);

/** The dates of my own class, soonest first, with the last two weeks. The class comes from the profile, never from the page address. */
export const classItems = (db: DB, v: Viewer | null): ClassItem[] => !hasClass(v) ? [] : all<ClassItem>(db,
  "select * from class_items where branch = ? and year = ? and due_on >= ? order by due_on, due_time, id limit 200", v.user.branch, v.user.year, addDays(todayIST(), -14));

/** The chat of my class and the people who keep its dates. */
export function classDesk(db: DB, v: Viewer) {
  allow(hasClass(v), "Classes are for current students with a confirmed account.");
  return {
    chat: one<{ slug: string }>(db, "select slug from channels where kind = 'class' and branch = ? and year = ?", v.user.branch, v.user.year)?.slug,
    reps: all<Pick<Person, "id" | "name">>(db, `select distinct u.id, u.name from roles r join users u on u.id = r.user_id where r.role = 'class_rep' and r.branch = ? and r.year = ?
      and u.verified = 1 and u.suspended = 0 and ${ACTIVE} and ${visibleSql("u.id", "'everyone'", v.user.id)} order by u.name`, v.user.branch, v.user.year),
  };
}

/** Subjects of the class's two semesters, as ready answers for the form. */
export const classSubjects = (v: Viewer): string[] => {
  const list = SUBJECTS[PROGRAMMES.find(p => p.short === v.user.branch)?.id ?? ""] ?? {}, y = v.user.year ?? 0;
  // The odd semester runs from July to December, the even one from January to June.
  return (list[todayIST().slice(5, 7) >= "07" ? y * 2 - 1 : y * 2] ?? []).filter(s => s.kind !== "elective").map(s => s.name);
};

const tellClass = (db: DB, v: Viewer, i: Pick<ClassItem, "branch" | "year">, text: string) =>
  run(db, "insert into notifications (user_id, text, link) select id, ?, '/class' from users where kind = 'student' and branch = ? and year = ? and verified = 1 and suspended = 0 and id != ?", text, i.branch, i.year, v.user.id);
const when = (i: Pick<ClassItem, "due_on" | "due_time">) => longDate(i.due_on) + (i.due_time && `, ${clock(`${i.due_on}T${i.due_time}`)}`);
const NOT_REP = "Only the class representative can change these dates.";

const Item = z.object({
  id: z.coerce.number().int().optional(),
  kind: z.enum(CLASS_KINDS, "Choose what it is."),
  title: z.string("Write the subject.").trim().min(2, "Write the subject.").max(80, "Keep it under 80 characters."),
  note: z.string().trim().max(400, "Keep the note under 400 characters.").default(""),
  due_on: z.iso.date("Choose the date."),
  due_time: z.union([z.literal(""), z.iso.time()], "Enter the time like 10:30.").default(""),
});
/** Adds a date, or changes the one with this id. The class of a stored date decides who may change it. */
export function saveClassItem(db: DB, v: Viewer, input: Input): string {
  const d = parse(Item, input), old = d.id ? one<ClassItem>(db, "select * from class_items where id = ?", d.id) : undefined;
  allow(d.id ? !!old && isClassRep(v, old.branch, old.year) : isMyRep(v), NOT_REP);
  allow(d.due_on >= todayIST() || d.due_on === old?.due_on, "Choose today or a later date.");
  allow(d.due_on <= addDays(todayIST(), 240), "Choose a date within the next 8 months.");
  const to = { branch: old?.branch ?? v.user.branch, year: old?.year ?? v.user.year!, due_on: d.due_on, due_time: d.due_time.slice(0, 5) }, name = `${d.kind}: ${d.title}`;
  if (old) {
    run(db, "update class_items set kind = ?, title = ?, note = ?, due_on = ?, due_time = ? where id = ?", d.kind, d.title, d.note, to.due_on, to.due_time, old.id);
    if (old.due_on !== to.due_on || old.due_time !== to.due_time) tellClass(db, v, to, `New date for ${name}: ${when(to)}.`);
    audit(db, v.user.id, "Changed class date", `class ${to.branch} ${to.year}`, `${name}, ${when(to)}`);
    return "Date changed.";
  }
  run(db, "insert into class_items (branch, year, kind, title, note, due_on, due_time, created_by) values (?,?,?,?,?,?,?,?)", to.branch, to.year, d.kind, d.title, d.note, to.due_on, to.due_time, v.user.id);
  tellClass(db, v, to, `${name} on ${when(to)}.`);
  audit(db, v.user.id, "Added class date", `class ${to.branch} ${to.year}`, `${name}, ${when(to)}`);
  return "Added. Your class has been told.";
}
export function removeClassItem(db: DB, v: Viewer, input: Input): string {
  const i = one<ClassItem>(db, "select * from class_items where id = ?", parse(z.object({ id: z.coerce.number().int() }), input).id);
  allow(!!i && isClassRep(v, i.branch, i.year), NOT_REP);
  if (!run(db, "delete from class_items where id = ?", i.id).changes) throw new UserError("This date is already gone.");
  if (i.due_on >= todayIST()) tellClass(db, v, i, `Taken off the class dates: ${i.kind}: ${i.title}, ${when(i)}.`);
  audit(db, v.user.id, "Removed class date", `class ${i.branch} ${i.year}`, `${i.kind}: ${i.title}`);
  return "Date removed.";
}
