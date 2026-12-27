import { z } from "zod";
import { allow, parse, UserError } from "./act";
import { all, one, run, type DB } from "./db";
import { addDays, todayIST } from "./format";
import type { Viewer } from "./permissions";
import { HOW, TOPICS, wantsOf, type How, type Topic } from "./topics";

// The alerts page. What someone has to answer comes from `todos` in home.ts and stays there until it is done, however often the alert was read.

export type Alert = { id: number; text: string; link: string; read: number; created_at: string };
/** SQL: alerts that are meant to be seen now. A held one waits for its time. */
export const DUE = "(show_at is null or datetime(show_at) <= datetime('now'))";
export const unreadAlerts = (db: DB, v: Viewer) => one<{ n: number }>(db, `select count(*) n from notifications where user_id = ? and read = 0 and archived = 0 and ${DUE}`, v.user.id)!.n;
export const alerts = (db: DB, v: Viewer, archived = false) => all<Alert>(db,
  `select id, text, link, read, coalesce(show_at, created_at) created_at from notifications where user_id = ? and archived = ? and ${DUE} order by datetime(coalesce(show_at, created_at)) desc, id desc limit 50`, v.user.id, archived ? 1 : 0);
/** Marks the alerts that were on the screen, so one that arrives meanwhile stays new. */
export const markAlertsRead = (db: DB, v: Viewer, ids: number[]) => {
  run(db, "update notifications set read = 1 where user_id = ? and id in (select value from json_each(?))", v.user.id, JSON.stringify(ids.map(Number).slice(0, 100)));
};

/** What to do with the ticked ones. Only ever the person's own. */
export function tidyAlerts(db: DB, v: Viewer, form: FormData): string {
  const ids = form.getAll("id").map(Number).filter(Number.isSafeInteger).slice(0, 100), { do: what } = parse(z.object({ do: z.enum(["archive", "back", "later"]) }), { do: form.get("do") });
  if (!ids.length) throw new UserError("Choose at least one alert.");
  const set = { archive: "archived = 1, read = 1", back: "archived = 0", later: "read = 0, show_at = ?" }[what];
  // 8 in the morning in India is 2:30 in UTC.
  const { changes: n } = run(db, `update notifications set ${set} where user_id = ? and id in (select value from json_each(?))`, ...(what === "later" ? [`${addDays(todayIST(), 1)} 02:30:00`] : []), v.user.id, JSON.stringify(ids));
  allow(Number(n) > 0, "These alerts are no longer here.");
  return { archive: "Archived.", back: "Back in your alerts.", later: "They come back tomorrow at 8 in the morning." }[what];
}

const Wants = z.object(Object.fromEntries(Object.keys(TOPICS).map(t => [t, z.enum(Object.keys(HOW) as [How, ...How[]], "Choose one.")])) as Record<Topic, z.ZodEnum<Record<How, How>>>);
export function saveWants(db: DB, v: Viewer, form: FormData): string {
  const d = parse(Wants, form);
  run(db, "update users set alerts = ? where id = ?", JSON.stringify({ ...wantsOf(v.user), ...d }), v.user.id);
  // Someone who turns news off does not want what was held for tonight either. "At once" lets it through now.
  for (const t of Object.keys(TOPICS) as Topic[]) if (d[t] === "off") run(db, "delete from notifications where user_id = ? and topic = ? and show_at is not null and datetime(show_at) > datetime('now')", v.user.id, t);
    else if (d[t] === "now") run(db, "update notifications set show_at = null where user_id = ? and topic = ? and datetime(show_at) > datetime('now')", v.user.id, t);
  return "Saved.";
}

/** Quiet for one chat. Its messages stay unread in the list, but send no alert. */
export function muteChat(db: DB, v: Viewer, channelId: number, on: boolean): string {
  if (on) run(db, "insert or ignore into mutes (user_id, channel_id) values (?, ?)", v.user.id, channelId);
  else run(db, "delete from mutes where user_id = ? and channel_id = ?", v.user.id, channelId);
  return on ? "This chat is quiet now." : "This chat sends alerts again.";
}
export const isMuted = (db: DB, userId: number, channelId: number) => !!one(db, "select 1 from mutes where user_id = ? and channel_id = ?", userId, channelId);
