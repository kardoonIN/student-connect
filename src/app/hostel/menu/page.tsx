import type { Metadata } from "next";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { inDays, todayIST } from "@/lib/format";
import { hostelBySlug, hostelsFor, messRatings, messTimes, weekday, weekMenu } from "@/lib/hostel";
import { MEAL_IDS, MEALS } from "@/lib/mess";
import { runsMess } from "@/lib/permissions";
import { Star } from "../stars";
import { Which } from "../which";
import { WeekForm } from "./week-form";

export const metadata: Metadata = { title: "Mess menu" };

export default async function MessMenu({ searchParams }: PageProps<"/hostel/menu">) {
  const v = await requireViewer(), db = getDb(), mine = hostelsFor(db, v, runsMess), want = (await searchParams).h;
  if (!mine.length) return <NoAccess>Only a hostel&apos;s mess secretary or mess members can write its menu.</NoAccess>;
  const x = hostelBySlug(db, (mine.find(m => m.slug === want) ?? mine[0]).slug)!, r = messRatings(db, v, x.id), days = [...new Set(r.meals.map(m => m.day))];
  return (
    <Page title="Mess menu" intro={x.name}>
      <Which hostels={mine} now={x.slug} />
      <Section title="The week"><WeekForm key={x.id} id={x.id} week={weekMenu(db, v, x.id)} times={messTimes(x)} note={x.mess_note} today={weekday(todayIST())} /></Section>
      <Section title="What people thought">
        {days.length ? <>
          <ul className="rows">{days.map(d => (
            <li key={d}><h3 className="mb-2">{inDays(d)}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">{MEAL_IDS.map(m => ({ m, x: r.meals.find(y => y.day === d && y.meal === m) })).filter(y => y.x).map(({ m, x }) => (
                <div key={m}><dt className="hint">{MEALS[m]}</dt><dd className="flex items-center gap-1.5 text-lg font-bold"><Star size={18} className="fill-current" />{x!.avg}<span className="hint font-normal">from {x!.n}</span></dd></div>
              ))}</dl></li>
          ))}</ul>
          {r.notes.length > 0 && <details className="mt-3"><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Read the notes ({r.notes.length})</summary>
            <ul className="rows mt-2">{r.notes.map((n, i) => <li key={i}><p className="wrap-anywhere">{n.note}</p><p className="hint">{MEALS[n.meal]}, {inDays(n.day).toLowerCase()}. {n.stars} of 5</p></li>)}</ul></details>}
          <p className="hint mt-3">The last two weeks. Names are never shown.</p>
        </> : <Empty>No ratings in the last two weeks.</Empty>}
      </Section>
    </Page>
  );
}
