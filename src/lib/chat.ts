import { isMuted } from "./alerts";
import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, audit, DELETED, notify, one, run, type Channel, type DB, type Message, type Plan, type Talk, type Team } from "./db";
import { utcToIST } from "./format";
import type { Person } from "./people";
import { canModerate, canUseChannel, hasYearChat, isMember, isVerified, type Viewer } from "./permissions";
import { TAKES_PART } from "./plans";

/** Closes every open report about one message. `remove` also hides the message for everyone. */
export function decideReport(db: DB, v: Viewer, messageId: number, remove: boolean): string {
  allow(canModerate(v));
  const m = one<Message & { slug: string }>(db, "select m.*, c.slug from messages m join channels c on c.id = m.channel_id where m.id = ?", messageId);
  if (!m) throw new UserError("This message no longer exists.");
  allow(m.user_id !== v.user.id, "This is your own message. Another council member has to decide.");
  const reporters = all<{ reporter_id: number }>(db, "select reporter_id from reports where message_id = ? and status = 'open'", m.id);
  if (!reporters.length) throw new UserError("Someone has already decided this report.");
  run(db, "update reports set status = ?, decided_by = ? where message_id = ? and status = 'open'", remove ? "removed" : "kept", v.user.id, m.id);
  if (remove) run(db, "update messages set hidden = 1 where id = ?", m.id);
  // The text of a deleted account was kept only for this decision.
  run(db, `update messages set body = '' where id = ? and user_id in (select id from users where email like '%${DELETED}')`, m.id);
  audit(db, v.user.id, remove ? "Removed message" : "Kept message", `message ${m.id}`, "Reported in chat");
  for (const r of reporters)
    notify(db, r.reporter_id, remove ? "The council removed a message you reported." : "The council checked a message you reported and kept it.", `/chat/${m.slug}`);
  return remove ? "Message removed." : "Message kept.";
}

const PAGE = 50;
export const MAX_LENGTH = 1000;
export const REPORT_REASONS = ["Ragging or harassment", "Abuse or hate", "Spam or scam", "Leaked exam paper", "Something else"] as const;
export const NO_CHAT = "You can't use this chat.";
const CLOSED = "This talk is closed. You can't send new messages here.";
/** The only reactions there are, in the order they show, with the name a screen reader says. */
export const REACTIONS = { "👍": "Thumbs up", "❤️": "Heart", "😂": "Laughing", "🔥": "Fire", "🙏": "Thank you" } as const;
export type Emoji = keyof typeof REACTIONS;
/** SQL for "this role `r` is active right now", the same rule as loadViewer. */
export const ACTIVE = "datetime(r.starts_at) <= datetime('now') and (r.ends_at is null or datetime(r.ends_at) > datetime('now'))";

/** Everyone who is in a team or a plan right now, with the chat of that group. */
const IN_GROUP = `(select t.channel_id, m.user_id from teams t join team_members m on m.team_id = t.id and m.status = 'in' where t.status != 'removed'
  union all select p.channel_id, m.user_id from plans p join plan_members m on m.plan_id = p.id and m.status = 'in' join users u on u.id = m.user_id where p.status != 'removed' and ${TAKES_PART})`;

const mayUse = (db: DB, v: Viewer | null, c: Channel) =>
  canUseChannel(v, c, c.kind === "talk" ? one<Talk>(db, "select * from talks where channel_id = ?", c.id) : undefined,
    (c.kind === "group" || c.kind === "plan") && !!v && !!one(db, `select 1 from ${IN_GROUP} x where x.channel_id = ? and x.user_id = ?`, c.id, v.user.id));

/** The channel if this person may use it right now, else null. Reading and writing both go through here. */
export function channelFor(db: DB, v: Viewer | null, slug: string): Channel | null {
  const c = one<Channel>(db, "select * from channels where slug = ?", slug);
  return c && mayUse(db, v, c) ? c : null;
}

/** What the top of a chat shows: its name, and the club, the team or the other person behind it. Null if not allowed. */
export function chatHeader(db: DB, v: Viewer | null, slug: string) {
  const c = channelFor(db, v, slug);
  if (!v || !c) return null;
  const club = one<{ slug: string; palette: string; texture: string }>(db, "select slug, palette, texture from clubs where id = ?", c.club_id);
  const other = one<Person>(db, `select u.id, u.name, u.kind, u.year, u.branch, u.passout_year from talks t join users u on u.id in (t.from_id, t.to_id)
    where t.channel_id = ? and u.id != ?`, c.id, v.user.id);
  const team = one<Pick<Team, "id" | "kind">>(db, "select id, kind from teams where channel_id = ?", c.id);
  const plan = one<Pick<Plan, "id" | "kind" | "type">>(db, "select id, kind, type from plans where channel_id = ?", c.id);
  return { muted: ["talk", "group", "plan"].includes(c.kind) ? isMuted(db, v.user.id, c.id) : null, title: other?.name ?? c.name, about: c.about, kind: c.kind, club, team, plan, other };
}

/** The message someone replied to. Without a name it was removed, or its author is blocked by the reader. */
export type Quote = { id: number; user_id: number | null; name: string | null; body: string | null };
export type ChatMessage = { id: number; user_id: number; name: string; label: string | null; body: string; hidden: number; at: string; reply: Quote | null };
/** Message, emoji, how many people, and 1 if I am one of them. */
export type Reacted = [message: number, emoji: Emoji, n: number, mine: 0 | 1];
export type Chat = {
  messages: ChatMessage[]; more: boolean; removed: number[];
  /** All reactions on messages with an id between `from` and `to`. A message there that is not listed has none. */
  reactions: { from: number; to: number; list: Reacted[] };
};
const BLOCKED = "(select blocked_id from blocks where user_id = ?)";

/**
 * Up to 50 messages, oldest first: the latest ones, those before an id, or those after an id. Null if not allowed.
 * Text of removed messages and anything from people the reader blocked never leaves the server.
 */
export function readChat(db: DB, v: Viewer | null, slug: string, { before, after }: { before?: number; after?: number } = {}): Chat | null {
  const c = channelFor(db, v, slug);
  if (!v || !c) return null;
  const me = v.user.id, max = Number.MAX_SAFE_INTEGER;
  const rows = all<Omit<ChatMessage, "at" | "reply"> & { created_at: string; q: number | null; q_user: number | null; q_name: string | null; q_body: string | null }>(db,
    `select m.id, m.user_id, u.name, m.hidden, m.created_at, case when m.hidden then '' else m.body end body, coalesce(
       (select coalesce(r.title, 'Student council') || case r.wing when 'cultural' then ', Arts and Cultural' when 'sports' then ', Sports' when 'technical' then ', Technical' else '' end from roles r where r.user_id = u.id and not u.suspended and ${ACTIVE}
          and r.role in ('general_secretary','joint_secretary','admin') limit 1),
       (select case r.role when 'core' then 'Core team' else 'Coordinator' end from roles r where r.user_id = u.id and not u.suspended and ${ACTIVE} and r.role in ('coordinator','core') and r.club_id = ?2 order by r.role = 'core' limit 1),
       (select coalesce(r.title, 'Representative') from roles r where r.user_id = u.id and not u.suspended and ${ACTIVE} and ((r.role = 'class_rep' and r.branch = ?3 and r.year = ?4) or (r.role in ('mess_secretary','mess_member') and r.hostel_id = ?5)) limit 1),
       case when u.kind = 'alumni' then 'Alumni' || coalesce(' ' || u.passout_year, '') end) label,
       case when not m.hidden then m.reply_to end q, w.id q_user, w.name q_name, substr(q.body, 1, 140) q_body
     from messages m join users u on u.id = m.user_id
     left join messages q on q.id = m.reply_to and not m.hidden and not q.hidden and q.user_id not in ${BLOCKED.replace("?", "?1")}
     left join users w on w.id = q.user_id
     where m.channel_id = ?6 and m.id > ?7 and m.id < ?8 and m.user_id not in ${BLOCKED.replace("?", "?1")}
     order by m.id ${after === undefined ? "desc" : "asc"} limit ${PAGE}`,
    me, c.club_id, c.branch, c.year, c.hostel_id, c.id, after ?? 0, before ?? max);
  if (after === undefined) rows.reverse();
  // A poll sends the reactions of the latest messages again, because others may have changed them.
  const from = after === undefined ? rows[0]?.id ?? 0
    : one<{ id: number }>(db, `select coalesce(min(id), 0) id from (select id from messages where channel_id = ? order by id desc limit ${PAGE})`, c.id)!.id;
  const to = before === undefined ? max : rows.at(-1)?.id ?? 0;
  return {
    messages: rows.map(({ created_at, q, q_user, q_name, q_body, ...m }) => ({ ...m, at: utcToIST(created_at), reply: q === null ? null : { id: q, user_id: q_user, name: q_name, body: q_body } })),
    more: rows.length === PAGE,
    // Lets open screens take a message down after it is removed.
    removed: all<{ id: number }>(db, `select id from messages where channel_id = ? and hidden = 1 order by id desc limit ${PAGE}`, c.id).map(m => m.id),
    reactions: { from, to, list: all<{ id: number; emoji: Emoji; n: number; mine: 0 | 1 }>(db,
      `select m.id, x.emoji, count(*) n, max(x.user_id = ?) mine from messages m join reactions x on x.message_id = m.id
       where m.channel_id = ? and m.id between ? and ? and not m.hidden and m.user_id not in ${BLOCKED} and x.user_id not in ${BLOCKED} group by m.id, x.emoji`,
      me, c.id, from, to, me, me).map(x => [x.id, x.emoji, x.n, x.mine]) },
  };
}

const Body = z.object({
  body: z.string("Write a message first.").trim().min(1, "Write a message first.").max(MAX_LENGTH, `Keep it under ${MAX_LENGTH} characters.`),
  reply_to: z.number().int().nullish(),
});

/** After a block, a private talk is closed for both people. */
const talkClosed = (db: DB, channelId: number) => !!one(db, `select 1 from talks t join blocks b on (b.user_id = t.from_id and b.blocked_id = t.to_id) or (b.user_id = t.to_id and b.blocked_id = t.from_id)
  where t.channel_id = ?`, channelId);

export function sendMessage(db: DB, v: Viewer, slug: string, input: Record<string, unknown>) {
  const c = channelFor(db, v, slug), me = v.user.id;
  allow(!!c, NO_CHAT);
  const { body, reply_to = null } = parse(Body, input);
  allow(!talkClosed(db, c.id), CLOSED);
  allow(reply_to === null || !!one(db, `select 1 from messages where id = ? and channel_id = ? and not hidden and user_id not in ${BLOCKED}`, reply_to, c.id, me), "The message you are replying to is no longer here.");
  const { n } = one<{ n: number }>(db, "select count(*) n from messages where user_id = ? and created_at > datetime('now', '-20 seconds')", me)!;
  if (n >= 8) throw new UserError("You are sending messages very fast. Wait a few seconds and try again.");
  run(db, "insert into messages (channel_id, user_id, body, reply_to) values (?, ?, ?, ?)", c.id, me, body, reply_to);
  alertOthers(db, v, c);
}

/** Private talks and groups send one alert to the others. While it is unread, new messages in the same chat add no more. */
function alertOthers(db: DB, v: Viewer, c: Channel) {
  if (!["talk", "group", "plan"].includes(c.kind)) return;
  const link = `/chat/${c.slug}`, text = c.kind === "talk" ? `${v.user.name} sent you a message.` : `New messages in “${c.name}”.`;
  for (const { id } of all<{ id: number }>(db, `select u.id from users u where u.id != ?1 and not u.suspended
      and (u.id in (select from_id from talks where channel_id = ?2 union select to_id from talks where channel_id = ?2)
        or u.id in (select x.user_id from ${IN_GROUP} x where x.channel_id = ?2))
      and not exists (select 1 from blocks where user_id = u.id and blocked_id = ?1)
      and not exists (select 1 from mutes where user_id = u.id and channel_id = ?2)
      and not exists (select 1 from notifications where user_id = u.id and link = ?3 and read = 0)`, v.user.id, c.id, link)) {
    // The old one is read, so it makes room. Otherwise a long talk would push out every other alert.
    run(db, "delete from notifications where user_id = ? and link = ? and text = ?", id, link, text);
    notify(db, id, text, link);
  }
}

/** Remembers how far this person has read in a chat. Its alert is done then too. Says if anything changed. */
export function markRead(db: DB, v: Viewer, slug: string, input: Record<string, unknown>): boolean {
  const c = channelFor(db, v, slug);
  allow(!!c, NO_CHAT);
  const { seen } = parse(z.object({ seen: z.number().int().min(0) }), input);
  const read = run(db, `insert into reads (user_id, channel_id, last_id) values (?1, ?2, (select coalesce(max(id), 0) from messages where channel_id = ?2 and id <= ?3))
    on conflict do update set last_id = excluded.last_id where excluded.last_id > last_id`, v.user.id, c.id, seen);
  const alert = run(db, "update notifications set read = 1 where user_id = ? and link = ? and read = 0", v.user.id, `/chat/${c.slug}`);
  return !!read.changes || !!alert.changes;
}

// shortcut: counted in this server process, move to the database when the site runs on more than one server
const taps = new Map<number, number[]>();

/** Adds my reaction, or takes it back if it is there. */
export function toggleReaction(db: DB, v: Viewer, slug: string, input: Record<string, unknown>) {
  const { id, emoji } = parse(z.object({ id: z.number().int(), emoji: z.enum(Object.keys(REACTIONS) as Emoji[], "Choose one of the reactions.") }), input);
  const m = messageFor(db, v, id), c = channelFor(db, v, slug);
  allow(c?.id === m.channel_id, NO_CHAT);
  allow(!m.hidden, "This message was removed.");
  allow(!talkClosed(db, m.channel_id), CLOSED);
  const recent = (taps.get(v.user.id) ?? []).filter(t => t > Date.now() - 20_000);
  if (recent.length >= 20) throw new UserError("You are reacting very fast. Wait a few seconds and try again.");
  taps.set(v.user.id, [...recent, Date.now()]);
  if (!run(db, "delete from reactions where message_id = ? and user_id = ? and emoji = ?", id, v.user.id, emoji).changes)
    run(db, "insert into reactions (message_id, user_id, emoji) values (?, ?, ?)", id, v.user.id, emoji);
}

/** A message in a channel this person may use. Refuses everything else. */
function messageFor(db: DB, v: Viewer, id: number): Message {
  const m = one<Message>(db, "select * from messages where id = ?", id);
  const c = m && one<Channel>(db, "select * from channels where id = ?", m.channel_id);
  allow(!!c && mayUse(db, v, c), NO_CHAT);
  return m!;
}
const Id = z.coerce.number().int();

export function reportMessage(db: DB, v: Viewer, form: FormData): string {
  const { id, reason } = parse(z.object({ id: Id, reason: z.enum(REPORT_REASONS, "Choose a reason.") }), form);
  const m = messageFor(db, v, id);
  if (m.user_id === v.user.id) throw new UserError("This is your own message. You can delete it.");
  if (m.hidden) throw new UserError("This message is already removed.");
  if (one(db, "select 1 from reports where message_id = ? and reporter_id = ?", m.id, v.user.id)) throw new UserError("You have already reported this message.");
  run(db, "insert into reports (message_id, reporter_id, reason) values (?, ?, ?)", m.id, v.user.id, reason);
  return "Report sent to the student council.";
}

export function deleteMessage(db: DB, v: Viewer, form: FormData): string {
  const m = messageFor(db, v, parse(z.object({ id: Id }), form).id);
  allow(m.user_id === v.user.id, "You can delete only your own messages.");
  run(db, "update messages set hidden = 1 where id = ?", m.id);
  return "Message deleted.";
}

export const CHANNEL_GROUPS = ["Private chats", "Teams and plans", "My class", "My hostel", "My clubs", "Campus", "Alumni", "Other clubs"] as const;
export type ChannelRow = {
  id: number; slug: string; title: string; group: typeof CHANNEL_GROUPS[number]; palette: string | null; texture: string | null; team: Team["kind"] | null; plan: Plan["kind"] | null; kind: Channel["kind"];
  last_id: number | null; last_name: string | null; last_body: string | null; at: string | null; unread: number;
};

/** SQL for a message `x` that can be new for me. Takes my id twice. */
const FROM_OTHERS = `x.user_id != ? and not x.hidden and x.user_id not in ${BLOCKED}`;
/** SQL for "x is new" when `d` is what I have read. A chat I never opened counts only the last 3 days, so nobody starts with hundreds. */
const IS_NEW = "x.id > coalesce(d.last_id, 0) and (d.last_id is not null or x.created_at > datetime('now', '-3 days'))";

/** Every channel this person can use, with its last message. */
export function channelList(db: DB, v: Viewer): ChannelRow[] {
  const me = v.user.id;
  const rows = all<Channel & Omit<ChannelRow, "title" | "group" | "at"> & { other: string | null; follows: number; last_at: string | null }>(db,
    `select c.*, k.palette, k.texture, g.kind team, p.kind plan, o.name other, exists(select 1 from follows f where f.club_id = c.club_id and f.user_id = ?) follows,
       (select count(*) from messages x where x.channel_id = c.id and ${FROM_OTHERS} and ${IS_NEW}) unread,
       m.id last_id, case when m.hidden then 'Message removed' else m.body end last_body, m.created_at last_at, case when m.user_id = ? then 'You' else u.name end last_name
     from channels c left join clubs k on k.id = c.club_id left join talks t on t.channel_id = c.id left join teams g on g.channel_id = c.id left join plans p on p.channel_id = c.id
     left join reads d on d.channel_id = c.id and d.user_id = ?
     left join users o on o.id = case when t.from_id = ? then t.to_id else t.from_id end
     left join messages m on m.id = (select x.id from messages x where x.channel_id = c.id and x.user_id not in ${BLOCKED} order by x.id desc limit 1)
     left join users u on u.id = m.user_id
     where (k.id is null or k.status = 'active') and (t.channel_id is null or ? in (t.from_id, t.to_id))
       and (c.kind not in ('group','plan') or exists (select 1 from ${IN_GROUP} y where y.channel_id = c.id and y.user_id = ?))
       and (c.kind != 'hostel' or c.hostel_id is ?) order by c.id`, me, me, me, me, me, me, me, me, me, v.hostel);
  return rows.filter(c => mayUse(db, v, c)).map(c => ({
    id: c.id, slug: c.slug, title: c.other ?? c.name, palette: c.palette, texture: c.texture, team: c.team, plan: c.plan, kind: c.kind, unread: c.unread,
    last_id: c.last_id, last_name: c.last_name, last_body: c.last_body, at: c.last_at && utcToIST(c.last_at),
    group: c.kind === "campus" ? "Campus" : ["year", "branch", "class"].includes(c.kind) ? "My class" : c.kind === "hostel" ? "My hostel" : c.kind === "alumni" ? "Alumni" : c.kind === "talk" ? "Private chats" : c.kind === "group" || c.kind === "plan" ? "Teams and plans"
      : c.follows || isMember(v, c.club_id) ? "My clubs" : "Other clubs",
  }));
}

/**
 * How many chats have something new: private talks, teams, plans, members-only clubs, my class, my hostel and the campus.
 * Runs on every page, so it asks only about the newest message of each chat. The list of chats repeats the rules of canUseChannel; a test compares the two.
 */
export function unreadChats(db: DB, v: Viewer | null): number {
  if (!isVerified(v)) return 0;
  const me = v.user.id, student = v.user.kind === "student";
  return one<{ n: number }>(db,
    `with mine(id) as (
       select id from channels where kind = 'campus' or (kind = 'year' and year = ?5) or (kind = 'branch' and branch = ?2) or (kind = 'class' and year = ?1 and branch = ?2) or (kind = 'hostel' and hostel_id = ?3)
       union select c.id from roles r join clubs k on k.id = r.club_id and k.status = 'active' join channels c on c.club_id = k.id and c.kind = 'club_members'
         where r.user_id = ?4 and r.role in ('member','core','coordinator') and ${ACTIVE}
       union select channel_id from talks where status = 'accepted' and ?4 in (from_id, to_id)
       union select x.channel_id from ${IN_GROUP} x where x.user_id = ?4)
     select count(*) n from mine left join reads d on d.channel_id = mine.id and d.user_id = ?4
     join messages x on x.id = (select x.id from messages x where x.channel_id = mine.id and ${FROM_OTHERS.replaceAll("?", "?4")} order by x.id desc limit 1) where ${IS_NEW}`,
    student ? v.user.year : null, student ? v.user.branch : null, v.hostel, me, hasYearChat(v) ? v.user.year : null)!.n;
}
