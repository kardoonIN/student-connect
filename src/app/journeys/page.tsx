import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Thing } from "@/components/club";
import { SearchBox } from "@/components/form";
import { Stage } from "@/components/hub";
import { JourneyTicket, OnlyConfirmed } from "@/components/plan";
import { Empty, Section } from "@/components/ui";
import { placeName } from "@/lib/places";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { addDays, plural, shortDate } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { DIRECTIONS, goingAround, journeys, myPlans, type Direction, type PlanRow } from "@/lib/plans";

export const metadata: Metadata = { title: "Going home" };

/** Tickets under their dates, so people who travel on the same day stand together. */
function ByDate({ list }: { list: PlanRow[] }) {
  return [...Map.groupBy(list, p => p.on_date)].map(([day, plans]) => (
    <div key={day} className="mb-6">
      <h3 className="mb-2.5 px-1">{shortDate(day)}</h3>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">{plans.map(p => <li key={p.id}><JourneyTicket p={p} /></li>)}</ul>
    </div>
  ));
}

export default async function Journeys({ searchParams }: PageProps<"/journeys">) {
  const v = await getViewer(), db = getDb(), q = await searchParams;
  const way = typeof q.way === "string" && Object.hasOwn(DIRECTIONS, q.way) ? q.way as Direction : undefined;
  const city = typeof q.city === "string" ? placeName(q.city.trim().slice(0, 90)) : "", date = typeof q.date === "string" && /^\d{4}-\d\d-\d\d$/.test(q.date) && !isNaN(Date.parse(q.date)) ? q.date : undefined;
  const link = (o: { city?: string; way?: string; date?: string }) => { const s = new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => !!e[1])); return s.size ? `/journeys?${s}` : "/journeys"; };
  if (!isVerified(v)) return (
    <div className="gutter pt-2 pb-16 md:pt-8"><Stage thing="train" title="Going home" line="Find people for the same train, bus or day." />
      <OnlyConfirmed v={v} thing="train" next="/journeys">See who is travelling to your city, and go together.</OnlyConfirmed></div>
  );
  const mine = myPlans(db, v, "journey"), open = journeys(db, v, { city, type: way, date }).filter(p => !p.mine);
  // My own home city comes first. It is read only from my own account, and nobody is shown as living there.
  const home = city || placeName(v.user.city), isHome = (p: PlanRow) => p.city.toLowerCase() === home.toLowerCase();
  const near = city ? open : open.filter(isHome), rest = city ? [] : open.filter(p => !isHome(p));
  const first = near.find(isHome), around = first ? goingAround(db, v, { city: first.city, type: first.type as Direction, date: date ?? first.on_date }) : 0;
  const share = (text: ReactNode, o: { city?: string; way?: string; date?: string } = {}) => <Link href={link(o).replace("/journeys", "/journeys/new")} className="btn btn-line">{text}</Link>;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="train" title="Going home" line="Find people for the same train, bus or day." action={<Link href="/journeys/new" className="btn">Share your journey</Link>} />

      {mine.length > 0 && <Section title="Your journeys"><ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">{mine.map(p => <li key={p.id}><p className="mb-1.5 px-1 font-semibold">{shortDate(p.on_date)}</p><JourneyTicket p={p} /></li>)}</ul></Section>}

      <search className="mb-8 block">
        <form action="/journeys">{way && <input type="hidden" name="way" value={way} />}<SearchBox label="Search by city" name="city" defaultValue={city} placeholder="Your city" key={city} /></form>
        <nav aria-label="Direction" className="mt-3 grid gap-2">
          <div className="segments">{([undefined, "home", "back"] as const).map(w => <Link key={w ?? ""} href={link({ city, way: w, date })} replace scroll={false} aria-current={w === way ? "page" : undefined}>{w ? DIRECTIONS[w] : "Both"}</Link>)}</div>
          {date && <Link href={link({ city, way })} replace scroll={false} className="chip justify-self-start" aria-current="true">Around {shortDate(date)}<span aria-hidden>×</span><span className="sr-only">, show all dates</span></Link>}
        </nav>
      </search>

      {home && (
        <Section title={city ? `To and from ${city}` : `Your city, ${home}`}>
          {near.length ? <>
            {first && around > 1 && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card bg-marker p-5 text-on-marker">
              <p className="max-w-[34ch]"><b>{plural(around, "person is", "people are")} travelling {first.type === "home" ? "to" : "from"} {first.city}</b> between {shortDate(addDays(date ?? first.on_date, -1))} and {shortDate(addDays(date ?? first.on_date, 1))}.</p>
              <Link href={`/journeys/new?${new URLSearchParams({ city: first.city, way: first.type })}`} className="btn btn-small bg-on-marker text-marker hover:bg-on-marker/85">Add your journey</Link>
            </div>}
            <ByDate list={near} />
          </> : <Empty picture={<Thing name="train" />} action={share("Share your journey", { city: home, way })}>No one has shared {mine.length ? "another" : "a"} journey {way === "home" ? "to" : way === "back" ? "from" : "to or from"} {home}{date && ` around ${shortDate(date)}`} yet. Share yours, and others can find you.</Empty>}
          {!city && <p className="hint">Your home city comes from your own profile. Others don&rsquo;t see it here.</p>}
        </Section>
      )}

      {!city && (rest.length > 0 ? <Section title={home ? "Other cities" : "Coming up"}>
        {!home && <p className="mb-4 text-soft"><Link href="/me" className="link">Add your home city</Link> to see it first. You choose who else can see it.</p>}
        <ByDate list={rest} />
      </Section> : !home && <Empty picture={<Thing name="train" />} action={share("Share your journey")}>No journeys are shared right now. Share yours, and others can find you.</Empty>)}
    </div>
  );
}
