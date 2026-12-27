import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ClubSwatch } from "@/components/club";
import { DayLeaf } from "@/components/event-list";
import { SearchBox } from "@/components/form";
import { ThingSwatch } from "@/components/hub";
import { PersonRow } from "@/components/person";
import { Empty, Page, RowLink, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { featuresFor } from "@/lib/features";
import { clock, plural, shortDate } from "@/lib/format";
import { LISTING_KINDS } from "@/lib/listings";
import { isVerified } from "@/lib/permissions";
import { searchAll } from "@/lib/search";

export const metadata: Metadata = { title: "Search" };

const IDEAS = ["photography", "drone", "Data Structures", "hackathon", "guitar", "GATE"];

export default async function Search({ searchParams }: PageProps<"/search">) {
  const v = await getViewer(), { q: raw } = await searchParams, q = (typeof raw === "string" ? raw : "").trim().slice(0, 80);
  const r = searchAll(getDb(), v, q), mine = v ? JSON.parse(v.user.interests) as string[] : [];
  const tools = q.length > 1 ? featuresFor(v, q).slice(0, 4) : [];
  const total = r ? tools.length + r.clubs.length + r.people.length + r.plans.length + r.listings.length + r.companies.length + r.placements.length + r.teams.length + r.events.length + r.papers.length : 0;
  return (
    <Page title="Search">
      <Form action="/search" role="search" className="mb-8"><SearchBox key={q} name="q" label="Search Student Connect" placeholder="Clubs, people, papers, plans" defaultValue={q} maxLength={80} autoComplete="off" autoFocus={!q} /></Form>
      {!r ? (
        <section><h2 className="mb-3">Try one of these</h2><ul className="flex flex-wrap gap-2">{IDEAS.map(i => <li key={i}><Link href={`/search?q=${encodeURIComponent(i)}`} className="chip">{i}</Link></li>)}</ul></section>
      ) : total === 0 ? (
        <Empty>Nothing found for “{q}”. Check the spelling or try a shorter word.{!isVerified(v) && " People show up here once your account is confirmed."}</Empty>
      ) : (
        <>
          <p role="status" className="sr-only">{plural(total, "result")}</p>
          {tools.length > 0 && <Section title="In the app" more={<Link className="link" href="/explore">Everything</Link>}><ul className="rows">{tools.map(f => <RowLink key={f.title} href={f.href} title={f.title} note={f.line} picture={<ThingSwatch thing={f.thing} />} />)}</ul></Section>}
          {r.clubs.length > 0 && <Section title="Clubs"><ul className="rows">{r.clubs.map(c => (
            <li key={c.slug} className="relative flex items-center gap-3.5"><ClubSwatch club={c} size={56} /><div><Link href={`/clubs/${c.slug}`} className="font-semibold after:absolute after:inset-0">{c.name}</Link>{!c.tagline.startsWith("[") && <p className="hint">{c.tagline}</p>}</div></li>
          ))}</ul></Section>}
          {r.people.length > 0 && <Section title="People" more={<Link className="link" href={`/people?q=${encodeURIComponent(q)}`}>All people</Link>}><ul className="rows">{r.people.map(p => <PersonRow key={p.id} p={p} mine={mine} />)}</ul></Section>}
          {r.teams.length > 0 && <Section title="Teams looking for people" more={<Link className="link" href="/team-up">All teams</Link>}><ul className="rows">{r.teams.map(t => (
            <li key={t.id} className="relative"><Link href={`/team-up/${t.id}`} className="font-semibold after:absolute after:inset-0">{t.title}</Link><p className="hint">{t.kind}, {plural(t.left, "place")} left</p></li>
          ))}</ul></Section>}
          {r.plans.length > 0 && <Section title="Journeys and outings" more={<Link className="link" href="/together">Together</Link>}><ul className="rows">{r.plans.map(p => (
            <li key={p.id} className="relative flex items-center gap-3.5"><ThingSwatch thing={p.kind === "journey" ? "train" : "ticket"} className="size-12.5" /><div className="min-w-0"><Link href={`/${p.kind === "journey" ? "journeys" : "outings"}/${p.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{p.title}</Link><p className="hint">{shortDate(p.on_date)}, {p.count} going</p></div></li>
          ))}</ul></Section>}
          {r.listings.length > 0 && <Section title="Pass it on" more={<Link className="link" href="/pass-on">All posts</Link>}><ul className="rows">{r.listings.map(l => (
            <li key={l.id} className="relative"><Link href={`/pass-on/${l.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{l.title}</Link><p className="hint">{LISTING_KINDS[l.kind]}{l.place && `. ${l.place}`}</p></li>
          ))}</ul></Section>}
          {r.companies.length + r.placements.length > 0 && <Section title="Placements" more={<Link className="link" href="/placements">All placements</Link>}><ul className="rows">
            {r.companies.map(c => <li key={c.company} className="relative"><Link href={`/placements?show=companies&set=${c.set}`} className="font-semibold after:absolute after:inset-0">{c.company}</Link><p className="hint">{c.line}</p></li>)}
            {r.placements.map(p => <li key={p.id} className="relative"><Link href={`/placements/${p.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{p.role}, {p.company}</Link><p className="hint">Told by {p.mine ? "you" : p.owner.name}, {p.year}</p></li>)}
          </ul></Section>}
          {r.events.length > 0 && <Section title="Events" more={<Link className="link" href="/events">All events</Link>}><ul className="rows">{r.events.map(e => (
            <li key={e.id} className="relative flex items-center gap-3.5"><DayLeaf day={e.starts_at} /><div><Link href={`/events/${e.id}`} className="font-semibold after:absolute after:inset-0">{e.title}</Link><p className="hint">{clock(e.starts_at)}, {e.venue}</p></div></li>
          ))}</ul></Section>}
          {r.papers.length > 0 && <Section title="Question papers"><ul className="rows">{r.papers.map(p => (
            <li key={p.subject} className="relative"><Link href={`/study?q=${encodeURIComponent(p.subject)}&branch=`} className="font-semibold after:absolute after:inset-0">{p.subject}</Link><p className="hint">{plural(p.n, "paper")}</p></li>
          ))}</ul></Section>}
        </>
      )}
    </Page>
  );
}
