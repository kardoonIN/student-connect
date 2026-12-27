// All dates are shown like "26 February 2027" and all times in IST.
const IST = "Asia/Kolkata";
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-24" in IST. */
export const todayIST = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** "2026-12-24T17:30" in IST, the same shape events are stored in. */
export const nowIST = (d = new Date()) => {
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${todayIST(d)}T${t}`;
};
export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysTo = (day: string, today = todayIST()) => Math.round((Date.parse(day.slice(0, 10) + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
/** "Today", "Tomorrow", "In 3 days", "2 days ago" */
export const inDays = (day: string, today = todayIST()) => {
  const n = daysTo(day, today);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n > 0 ? `In ${n} days` : `${-n} days ago`;
};

/** When something was posted: "Yesterday" for the last week, after that the date. */
export const postedOn = (day: string, today = todayIST()) => { const n = daysTo(day, today); return n <= 0 && n > -7 ? inDays(day, today) : longDate(day); };

/** When this college session began. Classes move up in July. */
export const sessionStart = (today = todayIST()) => `${Number(today.slice(0, 4)) - (today.slice(5, 7) < "07" ? 1 : 0)}-07-01`;

const asUTC = (day: string) => new Date(day.slice(0, 10) + "T00:00:00Z");
/** "2027-02-26" or "2027-02-26T17:30" -> "26 February 2027" */
export const longDate = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(asUTC(day));
/** "25 to 27 December 2026", or both dates in full when the month changes. */
export const dateSpan = (from: string, to: string) => from === to ? longDate(to) : `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : longDate(from)} to ${longDate(to)}`;
/** "Sat 26 Feb" */
export const shortDate = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(asUTC(day)).replace(",", "");
/** "2027-02-26T17:30" -> "5:30 pm" */
export const clock = (stamp: string) => {
  const [h, m] = stamp.slice(11, 16).split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
};
/** Database timestamps are UTC ("2026-12-24 06:10:00"). Returns the IST stamp for the helpers above. */
export const utcToIST = (stamp: string) => nowIST(new Date(stamp.replace(" ", "T") + "Z"));

export const yearName = (y: number | null) => (y ? ["First", "Second", "Third", "Final"][y - 1] + " year" : "");
export const whoLine = (u: { kind: string; year: number | null; branch: string; passout_year: number | null }) =>
  u.kind === "alumni" ? `Alumni ${u.passout_year ?? ""}, ${u.branch}`.replace(" ,", ",") : `${yearName(u.year)}, ${u.branch}`;
export const fileSize = (b: number) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const isPlaceholder = (s: string) => !s || s.startsWith("[");
