// Which news a person wants, and when. Only news can be turned off. Answers, changes, cancelled events, safety and anything that waits for them always come at once.
// Kept apart from alerts.ts, because `notify` in db.ts needs it.

export const TOPICS = { clubs: "Clubs I follow", notices: "Club notices", papers: "Juniors who need papers" } as const;
export const HOW = { now: "At once", daily: "Once a day, at 6 pm", off: "Never" } as const;
export type Topic = keyof typeof TOPICS;
export type How = keyof typeof HOW;

export function wantsOf(u: { alerts: string }): Record<Topic, How> {
  const saved = JSON.parse(u.alerts || "{}") as Partial<Record<Topic, How>>;
  return Object.fromEntries(Object.keys(TOPICS).map(t => [t, saved[t as Topic] ?? "now"])) as Record<Topic, How>;
}

/** When news should show: null for now, a time in UTC to hold it, or undefined to leave it out. In exam mode all news waits until the morning after. */
export function showAt(u: { alerts: string; exam_until: string }, topic: Topic, now = new Date()): string | null | undefined {
  const how = wantsOf(u)[topic], ist = new Date(now.getTime() + 330 * 60_000).toISOString();
  if (how === "off") return undefined;
  const day = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  if (u.exam_until && u.exam_until >= ist.slice(0, 10)) return `${day(u.exam_until, 1)} 02:30:00`; // 8 am in India
  return how === "now" ? null : `${ist.slice(11, 16) < "18:00" ? ist.slice(0, 10) : day(ist.slice(0, 10), 1)} 12:30:00`; // 6 pm in India
}
