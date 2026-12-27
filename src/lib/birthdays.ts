import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { detailSql, notBlockedSql, visibleSql } from "./audience";
import { all, notify, one, run, type DB } from "./db";
import { addDays, longDate, todayIST } from "./format";
import type { Person } from "./people";
import { isVerified, type Viewer } from "./permissions";

export const WISHES = ["Happy birthday!", "Have a great year ahead!", "Enjoy your day!", "Cake is on you today."] as const;

/** The day a birthday ("02-29") is kept in a year. In a year without 29 February it is 28 February. */
export function birthdayIn(birthday: string, year: number): string {
  const day = `${year}-${birthday}`;
  return birthday === "02-29" && new Date(day + "T00:00:00Z").toJSON().slice(5, 10) !== birthday ? `${year}-02-28` : day;
}
/** "03-14" as "14 March". 2024 has a 29 February. */
export const dayMonth = (birthday: string) => longDate(`2024-${birthday}`).replace(/ 2024$/, "");
export function nextBirthday(birthday: string, today = todayIST()): string {
  const year = Number(today.slice(0, 4)), day = birthdayIn(birthday, year);
  return day >= today ? day : birthdayIn(birthday, year + 1);
}

export type Birthday = Person & { day: string; wished: number };
const people = (db: DB, v: Viewer, year: number, only = 0) => all<Person & { birthday: string; wished: number }>(db,
  `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year, u.birthday, exists (select 1 from birthday_wishes w where w.to_id = u.id and w.from_id = ? and w.year = ?) wished
   from users u where u.birthday != '' and u.verified = 1 and u.suspended = 0 and u.id != ? and ? in (0, u.id) and ${visibleSql("u.id", detailSql("u", "birthday"), v.user.id)}`,
  v.user.id, year, v.user.id, only);

/** Birthdays from today, for people who let this viewer know. Today's come first. */
export function comingBirthdays(db: DB, v: Viewer | null, days = 30, today = todayIST()): Birthday[] {
  if (!isVerified(v)) return [];
  const last = addDays(today, days);
  return people(db, v, Number(today.slice(0, 4))).map(({ birthday, ...p }) => ({ ...p, day: nextBirthday(birthday, today) }))
    .filter(p => p.day <= last).sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
}

/** One wish for each person and year. They get an alert with the name and the words. */
export function wish(db: DB, v: Viewer, form: FormData, today = todayIST()): string {
  allow(isVerified(v), "The council has to confirm your account before you can send wishes.");
  const d = parse(z.object({ id: z.coerce.number().int(), text: z.enum(WISHES, "Choose a wish.") }), form), year = Number(today.slice(0, 4));
  const p = people(db, v, year, d.id)[0];
  allow(!!p && nextBirthday(p.birthday, today) === today, "You can't send a wish to this person today.");
  if (!run(db, "insert or ignore into birthday_wishes (to_id, from_id, year) values (?, ?, ?)", p.id, v.user.id, year).changes) throw new UserError(`You have already wished ${p.name}.`);
  notify(db, p.id, `${v.user.name} wished you: ${d.text}`, "/birthdays");
  return `Your wish reached ${p.name}.`;
}

const isMine = (v: Viewer, today: string) => !!v.user.birthday && !v.user.suspended && birthdayIn(v.user.birthday, Number(today.slice(0, 4))) === today;

/** People who wished me this year, on my birthday. Null on every other day. */
export const wishesForMe = (db: DB, v: Viewer, today = todayIST()): Person[] | null => !isMine(v, today) ? null : all<Person>(db,
  `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from birthday_wishes w join users u on u.id = w.from_id
   where w.to_id = ? and w.year = ? and u.suspended = 0 and ${notBlockedSql("w.to_id", "w.from_id")} order by w.rowid`, v.user.id, Number(today.slice(0, 4)));

/** The app's own wish. Adds the alert once, and says whether the big wish still has to be shown. Works even if nobody else may know the day. */
export function wishFromApp(db: DB, v: Viewer, today = todayIST()): boolean {
  const year = Number(today.slice(0, 4));
  if (!isMine(v, today) || v.user.wished_year >= year) return false;
  const text = `Happy birthday, ${v.user.name.split(" ")[0]}! Student Connect wishes you a wonderful ${year}.`;
  if (!one(db, "select 1 from notifications where user_id = ? and text = ?", v.user.id, text)) notify(db, v.user.id, text, "/birthdays");
  return true;
}
/** The person has seen the big wish. */
export function wishSeen(db: DB, v: Viewer, today = todayIST()): string {
  if (isMine(v, today)) run(db, "update users set wished_year = ? where id = ?", Number(today.slice(0, 4)), v.user.id);
  return "Have a lovely day.";
}
