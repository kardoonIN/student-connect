// Days are "2026-12-24", so they can be compared as text.
const two = (n: number) => String(n).padStart(2, "0");

/** The nearest day that may be chosen. */
export const within = (day: string, min?: string, max?: string) => (min && day < min ? min : max && day > max ? max : day);

/** A day that exists: 31 February becomes the last day of February. */
export function realDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${day.slice(0, 8)}${two(Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate()))}`;
}

/** Where the three wheels stand for "17:30": hour (0 is 12), minute, and 1 for pm. */
export const toWheels = (time: string) => { const [h, m] = time.split(":").map(Number); return { hour: h % 12, minute: m, pm: h >= 12 ? 1 : 0 }; };
export const fromWheels = ({ hour, minute, pm }: { hour: number; minute: number; pm: number }) => `${two(hour + pm * 12)}:${two(minute)}`;

/** The next five minutes after "17:32" is "17:35", a kinder place to start than the exact minute. */
export const nextFive = (time: string) => { const [h, m] = time.split(":").map(Number), t = Math.min(Math.ceil((h * 60 + m) / 5) * 5, 1435); return `${two(Math.floor(t / 60))}:${two(t % 60)}`; };
