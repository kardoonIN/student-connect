import Link from "next/link";
import { placesLeft } from "@/lib/events";
import type { EventRow } from "@/lib/home";
import { clock, longDate, nowIST } from "@/lib/format";
import { ClubSwatch } from "./club";

/** What a person should know at a glance: it is on now, they are going, or places are running out. */
export function EventTags({ e, now }: { e: EventRow; now: string }) {
  const left = placesLeft(e), on = e.starts_at <= now, few = left !== null && !e.mine && left <= 10;
  return !on && !e.mine && !few ? null : <span className="mt-1.5 flex flex-wrap gap-1.5">{on && <span className="tag tag-hot">Happening now</span>}{!!e.mine && <span className="tag tag-good">You are going</span>}{few && <span className="tag">{left ? `${left} ${left === 1 ? "place" : "places"} left` : "Full"}</span>}</span>;
}

/** The day as a small calendar leaf. */
export function DayLeaf({ day }: { day: string }) {
  const [d, month] = longDate(day).split(" ");
  return (
    <span className="grid size-13 shrink-0 place-content-center rounded-[30%] bg-wash text-center" title={longDate(day)}>
      <span className="display text-[1.375rem]/6 font-bold tracking-tight">{d}</span><span className="text-xs/4 font-semibold text-soft">{month.slice(0, 3)}</span>
    </span>
  );
}

/** The start time, in the place of the day when a list is already about one day. */
const TimeLeaf = ({ at }: { at: string }) => {
  const [time, half] = clock(at).split(" ");
  return <span className="grid h-13 w-14 shrink-0 place-content-center rounded-inner bg-wash text-center"><span className="display text-[1.0625rem]/5 font-bold tabular-nums">{time}</span><span className="text-xs/4 font-semibold text-soft">{half}</span></span>;
};

/** `oneDay`: the heading above already says the day, so each row shows its time instead. */
export function EventList({ events, oneDay }: { events: EventRow[]; oneDay?: boolean }) {
  const now = nowIST();
  return (
    <ol className="rows">
      {events.map(e => (
        <li key={e.id} className="relative flex items-center gap-3.5">
          {oneDay ? <TimeLeaf at={e.starts_at} /> : <DayLeaf day={e.starts_at} />}
          <div className="min-w-0 flex-1">
            <Link href={`/events/${e.id}`} className="font-semibold after:absolute after:inset-0">{e.title}</Link>
            <p className="hint">{!oneDay && `${clock(e.starts_at)}, `}{e.venue}{e.club_name && `. ${e.club_name}`}</p>
            <EventTags e={e} now={now} />
          </div>
          {e.palette && <ClubSwatch club={{ palette: e.palette, texture: e.texture! }} />}
        </li>
      ))}
    </ol>
  );
}
