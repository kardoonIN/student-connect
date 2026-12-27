import type { SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { notBlockedSql } from "./audience";
import { all, audit, notify, one, run, type DB, type Listing } from "./db";
import { lostMatches } from "./lost-match";
import type { Person } from "./people";
import { canPostListing, isVerified, ownsListing, type Viewer } from "./permissions";
import { contains } from "./study";

export type ListingKind = Listing["kind"];
export const LISTING_KINDS: Record<ListingKind, string> = { lost: "Lost", found: "Found", give: "Give away", lend: "Lend", sell: "Sell", want: "Looking for" };
const MAX_OPEN = 8;
/** Old posts leave the list by themselves, so it never fills up with things that are long gone. */
export const LISTING_DAYS = 60;

export type ListingRow = Pick<Listing, "id" | "kind" | "title" | "about" | "place" | "price" | "photo" | "photo_w" | "photo_h" | "photo_alt" | "status" | "created_at"> & { owner: Person; mine: boolean };

/** SQL: listing `l` of person `u` is open, and this viewer may see it. */
const seenSql = (v: Viewer) => `l.status = 'open' and l.created_at > datetime('now', '-${LISTING_DAYS} days') and u.suspended = 0 and u.verified = 1 and ${notBlockedSql("l.user_id", String(v.user.id))}`;

function rows(db: DB, v: Viewer | null, where: string, args: SQLInputValue[], limit = 60): ListingRow[] {
  if (!isVerified(v)) return [];
  return all<Omit<ListingRow, "owner" | "mine"> & { owner: string }>(db, `select l.id, l.kind, l.title, l.about, l.place, l.price, l.photo, l.photo_w, l.photo_h, l.photo_alt, l.status, l.created_at,
      json_object('id', u.id, 'name', u.name, 'kind', u.kind, 'year', u.year, 'branch', u.branch, 'passout_year', u.passout_year) owner
    from listings l join users u on u.id = l.user_id where ${where} order by l.id desc limit ?`, ...args, limit)
    .map(l => { const owner: Person = JSON.parse(l.owner); return { ...l, owner, mine: owner.id === v.user.id }; });
}

/** What others have posted, newest first. Without `kinds`, all of them. */
export function listings(db: DB, v: Viewer | null, { kinds, q = "", limit }: { kinds?: readonly ListingKind[]; q?: string; limit?: number } = {}): ListingRow[] {
  if (!isVerified(v)) return [];
  const like = contains(q.trim());
  return rows(db, v, `${seenSql(v)} and (? or l.kind in (select value from json_each(?))) and (l.title like ? escape '\\' or l.about like ? escape '\\' or l.place like ? escape '\\')`,
    [kinds ? 0 : 1, JSON.stringify(kinds ?? []), like, like, like], limit);
}
export const myListings = (db: DB, v: Viewer): ListingRow[] => rows(db, v, "l.user_id = ? and l.status = 'open'", [v.user.id]);
export const getListing = (db: DB, v: Viewer | null, id: number): ListingRow | null => !isVerified(v) || !Number.isSafeInteger(id) ? null
  : rows(db, v, `l.id = ? and (${seenSql(v)} or (l.user_id = ? and l.status != 'removed'))`, [id, v.user.id])[0] ?? null;
/** The photo opens only for people who can see the post right now. */
export const canSeeListingPhoto = (db: DB, v: Viewer | null, name: string): boolean =>
  isVerified(v) && !!one(db, `select 1 from listings l join users u on u.id = l.user_id where l.photo = ? and ${seenSql(v)}`, name);
/** For profiles: this person has something posted that I can see, so I may ask to connect. */
export const metInListing = (db: DB, v: Viewer, id: number): boolean =>
  isVerified(v) && !!one(db, `select 1 from listings l join users u on u.id = l.user_id where l.user_id = ? and ${seenSql(v)}`, id);

type Input = FormData | Record<string, unknown>;
const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max} characters.`).default("");
const NewListing = z.object({
  kind: z.enum(Object.keys(LISTING_KINDS) as ListingKind[], "Choose what this is."),
  title: z.string("Say what it is.").trim().min(3, "Say what it is, in at least 3 letters.").max(80, "Keep the title under 80 characters."),
  about: text(500, "the details"), place: text(80, "the place"),
  price: z.string().trim().default("").refine(s => s === "" || (/^\d+$/.test(s) && +s >= 1 && +s <= 100000), "Enter the price in whole rupees, or leave it empty."),
  photo_alt: text(200, "the photo description"),
});

/** Everything that can be refused before a photo is read and stored. */
export function checkListing(db: DB, v: Viewer, input: Input, hasPhoto: boolean) {
  allow(canPostListing(v), "The council has to confirm your account before you can post here.");
  const d = parse(NewListing, input);
  if (hasPhoto) allow(d.photo_alt.length >= 3, "Say what is in the photo, for students who cannot see it.");
  const { n } = one<{ n: number }>(db, "select count(*) n from listings where user_id = ? and status = 'open'", v.user.id)!;
  if (n >= MAX_OPEN) throw new UserError(`You already have ${MAX_OPEN} open posts. Mark one as done first.`);
  return d;
}

/** `photo` is already stored. If this fails, the caller deletes it. */
export function createListing(db: DB, v: Viewer, input: Input, photo: { name: string; width: number; height: number } | null): number {
  const d = checkListing(db, v, input, !!photo);
  const id = Number(run(db, "insert into listings (user_id, kind, title, about, place, price, photo, photo_w, photo_h, photo_alt) values (?,?,?,?,?,?,?,?,?,?)",
    v.user.id, d.kind, d.title, d.about, d.place, d.kind === "sell" && d.price ? Number(d.price) : null, photo?.name ?? null, photo?.width ?? null, photo?.height ?? null, photo ? d.photo_alt : "").lastInsertRowid);
  for (const m of lostMatches(db, v, d)) notify(db, m.owner.id, d.kind === "found" ? `Someone found “${d.title}”. It may be yours.` : `Someone lost “${d.title}”. It may be what you found.`, `/pass-on/${id}`);
  return id;
}

/** Marks my post as done, or takes it away. Returns the stored photo's name, for the caller to delete once this is saved. */
export function endListing(db: DB, v: Viewer, input: Input): string | null {
  const { id, how } = parse(z.object({ id: z.coerce.number().int(), how: z.enum(["done", "removed"]) }), input);
  const l = one<Listing>(db, "select * from listings where id = ? and status != 'removed'", id);
  allow(!!l && ownsListing(v, l), "Only the person who posted this can do this.");
  run(db, "update listings set status = ?, photo = null, photo_alt = '' where id = ?", how, id);
  if (how === "removed") audit(db, v.user.id, "Removed own post", `listing ${id}`);
  return l.photo;
}
