import Link from "next/link";
import { ClubSwatch, Sculpture, Thing } from "@/components/club";
import { EventList, EventTags } from "@/components/event-list";
import { tone } from "@/components/hub";
import { clock, longDate, nowIST, plural, shortDate } from "@/lib/format";
import type { EventRow } from "@/lib/home";
import { palette, studio } from "@/lib/posters";

type Days = { day: string; events: EventRow[] }[];
const name = (day: string, i: number) => (i === 0 ? "Today" : i === 1 ? "Tomorrow" : shortDate(day));

/** Seven days on one strip. The clubs with something that day sit under its date. */
export function WeekStrip({ days }: { days: Days }) {
  return (
    <nav aria-label="This week" className="card mb-8 grid grid-cols-7 p-1.5 md:mb-12 md:p-3">{days.map(({ day, events }, i) => {
      const inside = <><span className="text-[.8125rem] text-soft">{shortDate(day).slice(0, 3)}</span><span className="display text-xl/7 font-bold tracking-tight md:text-3xl/10">{Number(day.slice(8))}</span>
        <span className="flex h-6 -space-x-2.5 md:h-9">{events.slice(0, 2).map(e => e.palette ? <span key={e.id} className="rounded-[32%] ring-2 ring-paper"><ClubSwatch club={{ palette: e.palette, texture: e.texture! }} size={24} /></span> : <span key={e.id} className="size-6 rounded-[32%] bg-marker ring-2 ring-paper" />)}</span></>;
      const box = `flex min-h-22 flex-col items-center gap-0.5 rounded-inner pt-1.5 ${i === 0 ? "bg-wash" : ""}`;
      return events.length ? <a key={day} href={`#d${day}`} aria-label={`${longDate(day)}, ${plural(events.length, "event")}`} className={`${box} hover:bg-wash`}>{inside}</a> : <span key={day} className={`${box} text-soft`}>{inside}</span>;
    })}</nav>
  );
}

/** What is on now, or else the very next event, is a poster. Everything else is a timetable. */
export function ThisWeek({ days }: { days: Days }) {
  const now = nowIST(), all = days.flatMap(d => d.events), on = all.filter(e => e.starts_at <= now), big = new Set((on.length ? on : all.slice(0, 1)).map(e => e.id));
  return days.map(({ day, events }, i) => {
    const posters = events.filter(e => big.has(e.id)), rest = events.filter(e => !big.has(e.id));
    return events.length > 0 && (
    <section key={day} id={`d${day}`} className="mb-8 scroll-mt-4 md:mb-10 md:scroll-mt-26">
      <h2 className="mb-3">{name(day, i)}</h2>
      {posters.length > 0 && <ul className="grid gap-3 md:grid-cols-2 md:gap-4">{posters.map(e => <li key={e.id} className={posters.length === 1 ? "md:col-span-2" : ""}><Poster e={e} now={now} /></li>)}</ul>}
      {rest.length > 0 && <div className={posters.length ? "mt-3 md:mt-4" : ""}><EventList oneDay events={rest} /></div>}
    </section>
    );
  });
}

/** An event as a small poster in its club's colour, with the club's sculpture. */
function Poster({ e, now }: { e: EventRow; now: string }) {
  return (
    <Link href={`/events/${e.id}`} className="tile flex min-h-48 flex-col justify-between gap-3 p-5" style={e.palette ? { ...studio(e.palette), color: palette(e.palette).fg } : tone("calendar")}>
      {e.palette ? <Sculpture club={{ palette: e.palette, texture: e.texture! }} sizes="14rem" className="absolute -top-3 -right-7 w-36 md:w-52" /> : <Thing name="calendar" small={false} className="absolute -top-2 -right-4 w-36 md:w-44" />}
      <span className="display relative text-xl font-bold">{clock(e.starts_at)}</span>
      <span className="relative max-w-[66%]"><span className="display block text-2xl/6.5 font-bold tracking-tight wrap-anywhere">{e.title}</span><span className="mt-1.5 block text-[.9375rem]/5 font-medium">{e.venue}{e.club_name ? `. ${e.club_name}` : ""}</span><span className="text-ink [&_.tag-good]:bg-paper"><EventTags e={e} now={now} /></span></span>
    </Link>
  );
}
