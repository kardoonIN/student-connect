import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { Stage } from "@/components/hub";
import { OnlyConfirmed, OutingArt, outingColour, OutingTicket } from "@/components/plan";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { addDays, longDate, plural, shortDate, todayIST } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { myPlans, OUTINGS, outings } from "@/lib/plans";
import { palette, studio } from "@/lib/posters";

export const metadata: Metadata = { title: "Outings" };

export default async function Outings({ searchParams }: PageProps<"/outings">) {
  const v = await getViewer(), db = getDb(), today = todayIST(), week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  if (!isVerified(v)) return (
    <div className="gutter pt-2 pb-16 md:pt-8"><Stage thing="ticket" title="Outings" line="A movie, a meal, a match or a walk. Find company." />
      <OnlyConfirmed v={v} thing="ticket" next="/outings">See who is going out, and join them.</OnlyConfirmed></div>
  );
  const asked = (await searchParams).day, day = week.find(d => d === asked);
  const mine = myPlans(db, v, "outing"), open = outings(db, v), shown = open.filter(p => day ? p.on_date === day : !p.mine);
  const tile = (d: string) => { const n = open.filter(p => p.on_date === d).length, on = d === day, [name, date] = shortDate(d).split(" "); return (
    <Link key={d} href={on ? "/outings" : `/outings?day=${d}`} replace scroll={false} aria-current={on ? "date" : undefined} aria-label={`${longDate(d)}, ${n ? plural(n, "outing") : "nothing yet"}`}
      className={`grid min-h-18 content-center justify-items-center rounded-inner transition-[scale] duration-500 ease-spring active:scale-95 ${on ? "bg-marker text-on-marker" : "bg-paper"}`}>
      <span className="text-[.8125rem]/4">{d === today ? "Today" : name}</span><b className="display text-xl/7 tabular-nums">{date}</b><span aria-hidden className={`size-1.5 rounded-full ${n ? "bg-current" : ""}`} />
    </Link>); };
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="ticket" title="Outings" line="A movie, a meal, a match or a walk. Find company." />

      <Section title="What do you feel like?">
        <ul className="scroller gap-2.5">{Object.entries(OUTINGS).map(([type, name]) => (
          <li key={type}><Link href={`/outings/new?type=${type}`} className="tile flex h-36 w-31 flex-col justify-end p-3.5" style={{ ...studio(outingColour(type)), color: palette(outingColour(type)).fg }}>
            <OutingArt type={type} className="absolute top-1 right-1 size-22 object-contain" /><b className="relative leading-5">{name}</b></Link></li>
        ))}</ul>
      </Section>

      {mine.length > 0 && !day && <Section title="Your outings"><ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">{mine.map(p => <li key={p.id}><OutingTicket p={p} /></li>)}</ul></Section>}

      <Section title="Going out soon">
        <nav aria-label="Day" className="mb-5 grid grid-cols-7 gap-1 md:max-w-xl md:gap-2">{week.map(tile)}</nav>
        {day && <p className="mb-3 flex flex-wrap items-baseline justify-between gap-3"><b>{longDate(day)}</b><Link href="/outings" replace scroll={false} className="link">All days</Link></p>}
        {shown.length ? <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">{shown.map(p => <li key={p.id}><OutingTicket p={p} /></li>)}</ul>
          : <Empty picture={<Thing name="people" />} action={<Link href={day ? `/outings/new?date=${day}` : "/outings/new"} className="btn">Start an outing</Link>}>
            {day ? "Nothing is planned for this day yet." : "No one else has planned an outing yet."} Start one, and others can join you.</Empty>}
      </Section>
    </div>
  );
}
