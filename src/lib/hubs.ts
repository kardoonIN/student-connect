import { visibleSql } from "./audience";
import { comingBirthdays } from "./birthdays";
import { classItems } from "./class";
import { all, one, type DB } from "./db";
import { addDays, clock, inDays, longDate, nowIST, plural, shortDate, todayIST } from "./format";
import { councilCounts } from "./home";
import { myStay } from "./hostel";
import { LISTING_KINDS, listings } from "./listings";
import { isCouncil, isVerified, type Viewer } from "./permissions";
import { planSeenSql } from "./plans";

/** One line for a tile. `live` marks something that is happening now or waits for this person. */
export type Line = { text: string; live?: boolean };
const n = (db: DB, sql: string, ...p: (string | number | null)[]) => one<{ n: number }>(db, sql, ...p)!.n;

export function campusLines(db: DB, v: Viewer | null) {
  const today = todayIST(), now = nowIST();
  const auditions = n(db, "select count(distinct a.club_id) n from auditions a join clubs c on c.id = a.club_id where c.status = 'active' and a.status = 'open' and a.closes_on >= ?", today);
  const event = one<{ title: string; starts_at: string }>(db, "select title, starts_at from events where status = 'approved' and ends_at >= ? order by starts_at limit 1", now);
  const fest = one<{ name: string; starts_on: string; ends_on: string }>(db, "select name, starts_on, ends_on from fests where starts_on is not null and coalesce(ends_on, starts_on) >= ? order by starts_on limit 1", today);
  const playing = one<{ side_a: string; side_b: string }>(db, "select side_a, side_b from matches where status = 'live' order by starts_at limit 1");
  const match = one<{ side_a: string; side_b: string; starts_at: string }>(db, "select side_a, side_b, starts_at from matches where status = 'planned' and starts_at >= ? order by starts_at limit 1", now);
  const stay = v && myStay(db, v), due = classItems(db, v).find(i => i.due_on >= today);
  const waiting = v && isCouncil(v) ? Object.values(councilCounts(db, v)).reduce((a, b) => a + b, 0) : 0;
  return {
    clubs: auditions ? { text: `${plural(auditions, "club has", "clubs have")} auditions open`, live: true } : { text: "Find one that fits you" },
    events: event ? (event.starts_at <= now ? { text: `Now: ${event.title}`, live: true } : { text: `${shortDate(event.starts_at)}, ${clock(event.starts_at)}: ${event.title}` }) : { text: "Nothing planned yet" },
    fests: fest ? (fest.starts_on <= today ? { text: `${fest.name} is on`, live: true } : { text: `${fest.name} from ${longDate(fest.starts_on)}` }) : { text: "Cultural, sports and technical fests" },
    sports: playing ? { text: `Live: ${playing.side_a} v ${playing.side_b}`, live: true } : match ? { text: `${shortDate(match.starts_at)}: ${match.side_a} v ${match.side_b}` } : { text: "Matches and scores" },
    hostel: stay?.status === "in" ? { text: stay.hostel.name } : stay?.status === "asked" ? { text: "Waiting for your mess secretary" } : stay?.status === "ended" ? { text: "Your stay ended. Ask again", live: true } : { text: "Mess menu, notices and chat" },
    class: due ? { text: `${inDays(due.due_on)}: ${due.kind}, ${due.title}` } : { text: "Test dates, notices and chat" },
    council: waiting ? { text: plural(waiting, "thing waits", "things wait") + " for you", live: true } : { text: "Nothing is waiting" },
  } satisfies Record<string, Line>;
}

export function togetherLines(db: DB, v: Viewer | null) {
  const today = todayIST();
  if (!isVerified(v)) return null;
  const me = v.user.id, seen = planSeenSql(v);
  const asks = n(db, "select count(*) n from talks where to_id = ? and status = 'pending'", me);
  const teams = n(db, "select count(*) n from teams where status = 'open' and closes_on >= ? and created_by != ?", today, me);
  const trips = n(db, `select count(*) n from plans p where p.kind = 'journey' and p.status = 'open' and p.on_date >= ? and ${seen}`, today);
  const outing = all<{ title: string; on_date: string }>(db, `select p.title, p.on_date from plans p where p.kind = 'outing' and p.status = 'open' and p.on_date between ? and ? and ${seen} order by p.on_date, p.at_time`, today, addDays(today, 14));
  const thing = listings(db, v, { limit: 1 })[0];
  const born = comingBirthdays(db, v, 30, today), now = born.filter(b => b.day === today);
  const moments = n(db, `select count(distinct p.user_id) n from moments p join users u on u.id = p.user_id and u.verified = 1 and u.suspended = 0 where p.user_id != ? and datetime(p.expires_at) > datetime('now') and ${visibleSql("p.user_id", "p.audience", me)}`, me);
  return {
    people: asks ? { text: plural(asks, "person wants", "people want") + " to connect", live: true } : { text: "By year, branch or interest" },
    teams: teams ? { text: `${plural(teams, "team")} looking for people` } : { text: "Hackathon, project or match" },
    journeys: trips ? { text: `${plural(trips, "journey", "journeys")} coming up` } : { text: "Same train, same city" },
    outings: outing[0] ? { text: `${shortDate(outing[0].on_date)}: ${outing[0].title}` } : { text: "Movie, concert or a day out" },
    passOn: thing ? { text: `${LISTING_KINDS[thing.kind]}: ${thing.title}` } : { text: "Lost, found, give, lend or sell" },
    circle: moments ? { text: plural(moments, "person shared", "people shared") + " something", live: true } : { text: "Only for your closest people" },
    birthdays: now[0] ? { text: now[1] ? `${now[0].name} and ${now.length - 1} more today` : `${now[0].name} today`, live: true } : born[0] ? { text: `${born[0].name}, ${shortDate(born[0].day)}` } : { text: "Wish someone on their day" },
  } satisfies Record<string, Line>;
}
