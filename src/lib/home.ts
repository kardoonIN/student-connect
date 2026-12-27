import { all, one, type Club, type DB, type Event, type Notice, type Paper } from "./db";
import { notBlockedSql } from "./audience";
import { waitsSql } from "./events";
import { HELD, myOffers, until } from "./waitlist";
import { addDays, nowIST, plural, todayIST } from "./format";
import { canDecideClub, canDecideEvent, canInClub, canSeeNotice, isCouncil, isVerified, type Viewer } from "./permissions";

export type WallClub = { id: number; slug: string; name: string; palette: string; texture: string; tagline: string; wing: string; closes: string | null };
/** All active clubs, those with open auditions first. */
export const wallClubs = (db: DB) => all<WallClub>(db,
  `select c.id, c.slug, c.name, c.palette, c.texture, c.tagline, c.wing,
     (select min(closes_on) from auditions a where a.club_id = c.id and a.draft = 0 and a.status = 'open' and a.closes_on >= ?) closes
   from clubs c where c.status = 'active' order by closes is null, closes, c.name`, todayIST());

export type EventRow = { id: number; title: string; starts_at: string; ends_at: string; venue: string; club_name: string | null; club_slug: string | null; palette: string | null; texture: string | null; kind: string; places: number | null; fest_id: number | null; fest_name: string | null; going: number; mine: number; held: number };
/** Approved events that have not ended. */
export const upcomingEvents = (db: DB, viewerId: number | null, days = 14) => all<EventRow>(db,
  `select e.id, e.title, e.starts_at, e.ends_at, e.venue, c.name club_name, c.slug club_slug, coalesce(c.palette, f.palette) palette, coalesce(c.texture, f.texture) texture, e.kind, e.places, e.fest_id, f.name fest_name,
     (select count(*) from rsvps r where r.event_id = e.id) going, ${HELD} held,
     exists(select 1 from rsvps r where r.event_id = e.id and r.user_id = ?) mine
   from events e left join clubs c on c.id = e.club_id left join fests f on f.id = e.fest_id
   where e.status = 'approved' and e.ends_at >= ? and e.starts_at < ? order by e.starts_at`,
  viewerId, nowIST(), addDays(todayIST(), days + 1));

export type NoticeRow = Notice & { club_name: string | null; club_slug: string | null; club_wing: string | null };
const NOTICE = "select n.*, c.name club_name, c.slug club_slug, c.wing club_wing from notices n left join clubs c on c.id = n.club_id";
export const noticeById = (db: DB, id: number) => one<NoticeRow>(db, `${NOTICE} where n.id = ?`, id);
/** Council notices meant for this person, and notices from clubs they follow or belong to. */
export function visibleNotices(db: DB, v: Viewer | null, limit = 50) {
  const mine = new Set(v ? [...v.roles.map(r => r.club_id), ...all<{ club_id: number }>(db, "select club_id from follows where user_id = ?", v.user.id).map(f => f.club_id)] : []);
  return all<NoticeRow>(db,
    `${NOTICE} order by n.created_at desc, n.id desc limit 300`)
    .filter(n => canSeeNotice(v, n) && (n.club_id === null || mine.has(n.club_id))).slice(0, limit);
}

/** Papers for the person's branch and the two semesters of their year. */
export const papersForMe = (db: DB, v: Viewer) => all<Paper>(db,
  "select * from papers where status = 'approved' and branch = ? and semester in (?, ?) order by year desc, subject limit 5",
  v.user.branch, (v.user.year ?? 0) * 2 - 1, (v.user.year ?? 0) * 2);

export type Todo = { text: string; detail?: string; href: string; club?: { palette: string; texture: string }; step?: number };
const n = (db: DB, sql: string, ...p: (string | number)[]) => one<{ n: number }>(db, sql, ...p)!.n;

/** Counts of what waits for the council. Leaves out things this person may not decide. */
export function councilCounts(db: DB, v: Viewer) {
  const me = v.user.id;
  return {
    people: n(db, "select count(*) n from users where verified = 0 and suspended = 0 and email_ok = 1 and id != ?", me),
    events: all<Pick<Event, "created_by" | "changed_by" | "wing">>(db, `select created_by, changed_by, wing from events e where ${waitsSql()}`).filter(e => canDecideEvent(v, e)).length,
    papers: n(db, "select count(*) n from papers where status = 'pending' and uploaded_by != ?", me),
    reports: n(db, "select (select count(distinct message_id) from reports where status = 'open') + (select count(*) from (select 1 from flags where status = 'open' group by kind, target_id)) n"),
    clubs: all<Pick<Club, "proposed_by" | "wing">>(db, "select proposed_by, wing from clubs where status = 'pending'").filter(c => canDecideClub(v, c)).length,
    details: n(db, "select count(*) n from detail_changes d join users u on u.id = d.user_id where d.status = 'open' and u.suspended = 0 and u.id != ?", me),
    women: n(db, "select count(*) n from users where women = 'asked' and verified = 1 and suspended = 0 and id != ?", me),
  };
}
/** The council's queues: the name of its page, and one thing in it. */
export const QUEUES: Record<keyof ReturnType<typeof councilCounts>, [name: string, one: string]> = {
  people: ["Accounts", "account"], events: ["Events", "event"], papers: ["Papers", "paper"], reports: ["Reports", "report"], clubs: ["New clubs", "new club"],
  details: ["Name, branch and year", "account correction"], women: ["Women-only plans", "women-only request"],
};

/** What this person should act on, most urgent first. */
export function todos(db: DB, v: Viewer): Todo[] {
  if (!isVerified(v)) return [];
  const list: Todo[] = [];
  if (v.locked) list.push({ text: "Set up two-step sign-in", detail: "Your council tools open after it. It takes two minutes.", href: "/two-step" });
  for (const o of myOffers(db, v.user.id)) list.push({ text: `A place for you at ${o.title}`, detail: `Take it before ${until(o.offered_until)}.`, href: `/events/${o.id}` });
  for (const a of all<{ stage: string; slot: string; audition: number; slug: string; club: string; palette: string; texture: string }>(db,
    `select ap.stage, ap.slot, a.id audition, c.slug, c.name club, c.palette, c.texture from applications ap join auditions a on a.id = ap.audition_id join clubs c on c.id = a.club_id
     where ap.user_id = ? and ap.stage in ('shortlisted','audition') order by ap.updated_at desc`, v.user.id))
    list.push(a.stage === "audition"
      ? { text: `Your ${a.club} audition`, detail: a.slot || "The club will add the time here.", href: `/clubs/${a.slug}/apply?a=${a.audition}`, club: a, step: 3 }
      : { text: `${a.club} invites you`, detail: "Open it and choose your time.", href: `/clubs/${a.slug}/apply?a=${a.audition}`, club: a, step: 2 });
  const talks = n(db, `select count(*) n from talks t join users u on u.id = t.from_id where t.to_id = ? and t.status = 'pending' and u.suspended = 0 and ${notBlockedSql("t.from_id", "t.to_id")}`, v.user.id);
  if (talks) list.push({ text: plural(talks, "person wants", "people want") + " to connect with you", href: "/people" });
  for (const t of all<{ id: number; title: string; n: number }>(db, `select t.id, t.title, count(*) n from teams t join team_members m on m.team_id = t.id join users u on u.id = m.user_id
      where t.created_by = ? and t.status = 'open' and m.status = 'asked' and u.suspended = 0 and ${notBlockedSql("m.user_id", "t.created_by")} group by t.id`, v.user.id))
    list.push({ text: plural(t.n, "person wants", "people want") + " to join your team", detail: t.title, href: `/team-up/${t.id}` });
  for (const r of v.roles.filter(r => canInClub(v, r.club_id, "auditions"))) {
    const c = one<{ slug: string; name: string }>(db, "select slug, name from clubs where id = ?", r.club_id)!;
    const waiting = n(db, "select count(*) n from applications ap join auditions a on a.id = ap.audition_id where a.club_id = ? and ap.stage = 'applied'", r.club_id!);
    if (waiting) list.push({ text: `${plural(waiting, "new applicant")} for ${c.name}`, href: `/clubs/${c.slug}/manage/auditions` });
  }
  if (isCouncil(v)) {
    const parts = Object.entries(councilCounts(db, v)).filter(([, n]) => n).map(([key, n]) => plural(n, QUEUES[key as keyof typeof QUEUES][1]));
    if (parts.length) list.push({ text: "Waiting for the council", detail: parts.join(", "), href: "/council" });
  }
  return list;
}
