import type { SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, one, run, type Club, type DB, type Post } from "./db";
import { todayIST } from "./format";
import { canSeeListingPhoto } from "./listings";
import { canPostUpdate, canRemovePost, isVerified, type Viewer } from "./permissions";
import { isPhotoName } from "./photos";

const PER_DAY = 10;
/** An update is visible while nobody has taken it down and its club is live. */
const VISIBLE = "from posts p join clubs c on c.id = p.club_id and c.status = 'active' join users u on u.id = p.author_id where p.hidden = 0";

/** What the screen needs. `author` is null unless the viewer is a confirmed person. */
export type PostRow = Pick<Post, "id" | "body" | "created_at" | "photo" | "photo_w" | "photo_h" | "photo_alt"> & {
  club: Pick<Club, "slug" | "name" | "palette" | "texture">; author: { id: number; name: string } | null; likes: number; liked: boolean; removable: boolean;
};

function find(db: DB, v: Viewer | null, where: string, args: SQLInputValue[], limit: number): PostRow[] {
  type Row = Pick<Post, "id" | "club_id" | "author_id" | "body" | "created_at" | "photo" | "photo_w" | "photo_h" | "photo_alt"> & PostRow["club"] & { author: string; likes: number; liked: number };
  return all<Row>(db, `select p.id, p.club_id, p.author_id, p.body, p.created_at, p.photo, p.photo_w, p.photo_h, p.photo_alt, u.name author, c.slug, c.name, c.palette, c.texture,
      (select count(*) from likes l where l.post_id = p.id) likes, exists(select 1 from likes l where l.post_id = p.id and l.user_id = ?) liked
    ${VISIBLE} and ${where} order by p.id desc limit ?`, v?.user.id ?? null, ...args, limit)
    .map(({ slug, name, palette, texture, club_id, author_id, author, liked, ...post }) => ({
      ...post, club: { slug, name, palette, texture }, author: isVerified(v) ? { id: author_id, name: author } : null, liked: !!liked, removable: canRemovePost(v, { club_id }),
    }));
}

export const clubPosts = (db: DB, v: Viewer | null, clubId: number, limit: number) => find(db, v, "p.club_id = ?", [clubId], limit);
export const postById = (db: DB, v: Viewer | null, id: number): PostRow | undefined => find(db, v, "p.id = ?", [id], 1)[0];

/** Updates from the clubs this person follows or belongs to, newest first. From every club when those have none. `before` is the last id already shown. */
export function feed(db: DB, v: Viewer | null, { limit, before = Number.MAX_SAFE_INTEGER }: { limit: number; before?: number }): PostRow[] {
  const mine = v ? JSON.stringify([...v.roles.map(r => r.club_id), ...all<{ club_id: number }>(db, "select club_id from follows where user_id = ?", v.user.id).map(f => f.club_id)]) : "[]";
  const inMine = "p.club_id in (select value from json_each(?))";
  return one(db, `select 1 ${VISIBLE} and ${inMine} limit 1`, mine)
    ? find(db, v, `${inMine} and p.id < ?`, [mine, before], limit) : find(db, v, "p.id < ?", [before], limit);
}

/** A stored photo is public only while an update that people can see uses it. The photo of a lost, found or passed-on thing opens only for people who can see that post. */
export const canServePhoto = (db: DB, name: string, v: Viewer | null = null) => isPhotoName(name) && (!!one(db, `select 1 ${VISIBLE} and p.photo = ?`, name) || canSeeListingPhoto(db, v, name));

type Input = FormData | Record<string, unknown>;
const NewPost = z.object({
  club: z.string(),
  // Browsers send each new line as two characters.
  body: z.string("Write your update.").transform(s => s.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
    .pipe(z.string().min(3, "Write your update.").max(1000, "Keep your update under 1,000 characters.")),
  photo_alt: z.string().trim().max(200, "Describe the photo in up to 200 characters.").default(""),
  allowed: z.string().optional(),
});

/** Everything that can be refused before a photo is read and stored. */
export function checkPost(db: DB, v: Viewer, input: Input, hasPhoto: boolean) {
  const d = parse(NewPost, input);
  const club = one<Club>(db, "select * from clubs where slug = ? and status = 'active'", d.club);
  allow(!!club && canPostUpdate(v, club.id), "Only this club's coordinators can post its updates.");
  if (hasPhoto) {
    allow(d.photo_alt.length >= 3, "Say what is in the photo, for students who cannot see it.");
    allow(!!d.allowed, "Tick the box to say that you have permission from the people in this photo.");
  }
  // Stored times are UTC, and the day starts at midnight in IST.
  const { n } = one<{ n: number }>(db, "select count(*) n from posts where club_id = ? and date(created_at, '+330 minutes') = ?", club.id, todayIST())!;
  if (n >= PER_DAY) throw new UserError(`${club.name} has posted ${PER_DAY} updates today. You can post again tomorrow.`);
  return { ...d, club };
}

/** `photo` is already stored. If this fails, the caller deletes it. */
export function createPost(db: DB, v: Viewer, input: Input, photo: { name: string; width: number; height: number } | null) {
  const { club, body, photo_alt } = checkPost(db, v, input, !!photo);
  const { lastInsertRowid } = run(db, "insert into posts (club_id, author_id, body, photo, photo_w, photo_h, photo_alt) values (?,?,?,?,?,?,?)",
    club.id, v.user.id, body, photo?.name ?? null, photo?.width ?? null, photo?.height ?? null, photo ? photo_alt : "");
  audit(db, v.user.id, "Posted update", `post ${lastInsertRowid}`, club.name);
  return "Update posted.";
}

/** Takes an update down for good. Returns the stored photo's name, for the caller to delete once this is saved. */
export function removePost(db: DB, v: Viewer, postId: number): string | null {
  const p = one<Post>(db, "select * from posts where id = ? and hidden = 0", postId);
  allow(!!p && canRemovePost(v, p), "You cannot remove this update.");
  // The row stays, because a new update could otherwise get the same number and inherit its reports.
  run(db, "update posts set hidden = 1, photo = null, photo_alt = '' where id = ?", p.id);
  audit(db, v.user.id, "Removed update", `post ${p.id}`, p.body.slice(0, 120));
  return p.photo;
}

export function toggleLike(db: DB, v: Viewer, postId: number, like: boolean) {
  allow(isVerified(v), "The council has to confirm your account before you can like an update.");
  allow(!!one(db, `select 1 ${VISIBLE} and p.id = ?`, postId), "This update is no longer here.");
  if (like) run(db, "insert or ignore into likes (post_id, user_id) values (?, ?)", postId, v.user.id);
  else run(db, "delete from likes where post_id = ? and user_id = ?", postId, v.user.id);
  return like ? "Liked." : "Like removed.";
}
