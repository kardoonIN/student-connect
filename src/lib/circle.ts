import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { isConnected, notBlockedSql, visibleSql } from "./audience";
import { all, one, run, type DB, type Moment } from "./db";
import { clock, utcToIST } from "./format";
import { myPeople, type Person } from "./people";
import { canModerate, isVerified, type Viewer } from "./permissions";
import { isPhotoName } from "./photos";

// The close circle. Nobody is ever told that they were added or removed, so nothing here writes an alert or the council's record.

const PERSON = "u.id, u.name, u.kind, u.year, u.branch, u.passout_year";
const Id = z.object({ id: z.coerce.number().int() });
const CONFIRM = "The council has to confirm your account before you can use this.";

export const circlePeople = (db: DB, v: Viewer) => !isVerified(v) ? [] : all<Person>(db,
  `select ${PERSON} from circle k join users u on u.id = k.member_id where k.owner_id = ? and u.verified = 1 and u.suspended = 0 and ${notBlockedSql("k.owner_id", "k.member_id")} order by k.created_at, u.name`, v.user.id);

/** Connections who are not in my circle yet. */
export function canAdd(db: DB, v: Viewer): Person[] {
  const inside = new Set(circlePeople(db, v).map(p => p.id));
  return isVerified(v) ? myPeople(db, v).filter(p => !inside.has(p.id)) : [];
}
export const inMyCircle = (db: DB, v: Viewer, id: number) => !!one(db, "select 1 from circle where owner_id = ? and member_id = ?", v.user.id, id);

export function addToCircle(db: DB, v: Viewer, form: FormData): string {
  allow(isVerified(v), CONFIRM);
  const { id } = parse(Id, form), p = one<{ name: string }>(db, "select name from users where id = ? and verified = 1 and suspended = 0", id);
  allow(!!p && isConnected(db, v.user.id, id), "You can add only people you are connected with.");
  run(db, "insert or ignore into circle (owner_id, member_id) values (?, ?)", v.user.id, id);
  return `${p.name} is in your close circle. They are not told.`;
}

export function removeFromCircle(db: DB, v: Viewer, form: FormData): string {
  run(db, "delete from circle where owner_id = ? and member_id = ?", v.user.id, parse(Id, form).id);
  return "Removed. They are not told.";
}

// Moments: a few words or a photo for 24 hours

export type MomentRow = Pick<Moment, "id" | "body" | "photo" | "photo_w" | "photo_h" | "photo_alt"> & {
  at: string;
  /** Only on my own. Telling others would tell them that they are in someone's circle. */
  audience: string | null;
};
export type Sharer = { id: number; name: string; close: boolean; moments: MomentRow[] };

const LIVE = "from moments m join users u on u.id = m.user_id where datetime(m.expires_at) > datetime('now') and u.verified = 1 and u.suspended = 0";
const seenBy = (me: number) => `${LIVE} and ${visibleSql("m.user_id", "m.audience", me)}`;

/** Everyone who shared something I may see: me first, then my circle, then the others. The oldest moment of each person comes first. */
export function liveMoments(db: DB, v: Viewer | null): Sharer[] {
  if (!isVerified(v)) return [];
  const me = v.user.id;
  const rows = all<Moment & { name: string; close: number }>(db, `select m.*, u.name, exists (select 1 from circle k where k.owner_id = ? and k.member_id = m.user_id) close
    ${seenBy(me)} order by m.user_id = ? desc, close desc, m.id`, me, me);
  return [...Map.groupBy(rows, r => r.user_id)].map(([id, list]) => ({
    id, name: list[0].name, close: !!list[0].close,
    moments: list.map(m => ({ id: m.id, body: m.body, photo: m.photo, photo_w: m.photo_w, photo_h: m.photo_h, photo_alt: m.photo_alt, at: clock(utcToIST(m.created_at)), audience: id === me ? m.audience : null })),
  }));
}

/** SQL: a report about this moment waits for the council. */
const REPORTED = "exists (select 1 from flags f where f.kind = 'moment' and f.target_id = m.id and f.status = 'open')";
/** The council sees one single moment while a report about it is open, even after its day is over. Not their own. */
const maySee = (v: Viewer) => `(m.id in (select m.id ${seenBy(v.user.id)})${canModerate(v) ? ` or (m.user_id != ${v.user.id} and ${REPORTED})` : ""})`;

export function momentFor(db: DB, v: Viewer | null, id: number) {
  if (!isVerified(v) || !Number.isSafeInteger(id)) return null;
  const m = one<Moment & { name: string }>(db, `select m.*, u.name from moments m join users u on u.id = m.user_id where m.id = ? and ${maySee(v)}`, id);
  return m ? { id: m.id, user_id: m.user_id, name: m.name, body: m.body, photo: m.photo, photo_alt: m.photo_alt, at: clock(utcToIST(m.created_at)) } : null;
}
export const canOpenMomentPhoto = (db: DB, v: Viewer | null, file: string) =>
  isVerified(v) && isPhotoName(file) && !!one(db, `select 1 from moments m where m.photo = ? and ${maySee(v)}`, file);

type Input = FormData | Record<string, unknown>;
const PER_DAY = 10;
const NewMoment = z.object({
  body: z.string().transform(s => s.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()).pipe(z.string().max(280, "Keep it under 280 letters.")).default(""),
  audience: z.enum(["circle", "connections", "everyone"], "Choose who can see this."),
  photo_alt: z.string().trim().max(200, "Describe the photo in up to 200 letters.").default(""),
  allowed: z.string().optional(),
});

/** Everything that can be refused before a photo is read and stored. */
export function checkMoment(db: DB, v: Viewer, input: Input, hasPhoto: boolean) {
  allow(isVerified(v), CONFIRM);
  const d = parse(NewMoment, input);
  if (!d.body && !hasPhoto) throw new UserError("Write a few words or add a photo.");
  if (hasPhoto && !d.allowed) throw new UserError("Tick the box to say that everyone in this photo said yes.");
  if (one<{ n: number }>(db, "select count(*) n from moments where user_id = ? and datetime(created_at) > datetime('now', '-1 day')", v.user.id)!.n >= PER_DAY) throw new UserError(`You can share ${PER_DAY} moments a day. Try again tomorrow.`);
  return d;
}

/** `photo` is already stored. If this fails, the caller deletes it. */
export function addMoment(db: DB, v: Viewer, input: Input, photo: { name: string; width: number; height: number } | null) {
  const d = checkMoment(db, v, input, !!photo);
  run(db, "insert into moments (user_id, body, audience, photo, photo_w, photo_h, photo_alt, expires_at) values (?,?,?,?,?,?,?, datetime('now', '+1 day'))",
    v.user.id, d.body, d.audience, photo?.name ?? null, photo?.width ?? null, photo?.height ?? null, photo ? d.photo_alt : "");
  return "Shared. It disappears after 24 hours.";
}

/** Takes it out of sight at once. `clearMoments` deletes the row and the photo. */
export function endMoment(db: DB, v: Viewer, id: number): string {
  const m = one<Moment>(db, "select * from moments where id = ?", id);
  allow(isVerified(v) && m?.user_id === v.user.id, "You can delete only your own moments.");
  run(db, "update moments set expires_at = datetime('now', '-1 minute') where id = ?", id);
  return "Deleted.";
}

/** Deletes moments whose day is over and returns their photo files, for the caller to delete. One that was reported waits for the council's decision. */
export function clearMoments(db: DB): string[] {
  const over = all<{ id: number; photo: string | null }>(db, `select m.id, m.photo from moments m where datetime(m.expires_at) <= datetime('now') and not ${REPORTED}`);
  for (const { id } of over) {
    // A later moment can get the same number, and must not inherit old reports.
    run(db, "delete from flags where kind = 'moment' and target_id = ?", id);
    run(db, "delete from moments where id = ?", id);
  }
  return over.flatMap(m => m.photo ?? []);
}
