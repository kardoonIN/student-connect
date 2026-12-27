import { COLLEGE } from "@/college/college";
import type { Metadata } from "next";
import Link from "next/link";
import { ClubSwatch, ClubTile } from "@/components/club";
import { SearchBox } from "@/components/form";
import { Empty, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { clubsForMe, type ShownClub } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { plural } from "@/lib/format";
import { canProposeClub, WINGS } from "@/lib/permissions";

export const metadata: Metadata = { title: "Clubs" };

/** Your own few clubs first. All of them only when you ask. */
export default async function Clubs({ searchParams }: PageProps<"/clubs">) {
  const v = await getViewer(), search = await searchParams, q = String(search.q ?? "").trim(), wing = String(search.wing ?? "");
  const { mine, open, picked, all, offices, likes } = clubsForMe(getDb(), v);
  if (search.all || q || wing || !v) return <AllClubs clubs={all} offices={offices} q={q} wing={wing} register={canProposeClub(v)} signedIn={!!v} />;
  // Your own clubs count too, so this number is the one on Campus.
  const taking = [...open, ...mine].filter(c => c.closes).length;
  return (
    <Page wide thing="flag" title="Clubs" intro={taking ? `${plural(taking, "club takes", "clubs take")} new people right now.` : "The clubs that matter to you."} action={<Link href="/clubs?all=1" className="btn btn-line">All {all.length} clubs</Link>}>
      {open.length > 0 && <Section title="Open auditions"><ul className={`grid gap-3 md:gap-4 ${open.length > 1 ? "sm:grid-cols-2" : ""}`}>{open.map(c => <li key={c.id}><ClubTile club={c} closes={c.closes} big className="h-96 md:h-112" /></li>)}</ul></Section>}
      {mine.length > 0 && <Section title="Your clubs"><Rows clubs={mine} /></Section>}
      <Section title="You may like">
        {picked.length ? <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">{picked.map(c => <li key={c.id}><ClubTile club={c} className="aspect-[4/5]" /><p className="hint mt-2 px-1">{c.why}</p></li>)}</ul>
          : <Empty action={<div className="flex flex-wrap gap-2.5">{!likes && <Link href="/me" className="btn">Choose my interests</Link>}<Link href="/clubs?all=1" className="btn btn-line">Look at all clubs</Link></div>}>{likes ? "No other club matches your interests right now." : "Tell us what you enjoy, and we show the clubs that fit."}</Empty>}
      </Section>
    </Page>
  );
}

const Rows = ({ clubs }: { clubs: ShownClub[] }) => <ul className="rows">{clubs.map(c => (
  <li key={c.id}><Link href={`/clubs/${c.slug}`} className="flex items-center gap-3.5"><ClubSwatch club={c} size={56} /><span className="min-w-0 flex-1"><b className="block font-semibold">{c.name}</b><span className="hint block">{c.why || (c.tagline.startsWith("[") ? "" : c.tagline)}</span></span>{c.closes && <span className="tag tag-hot">Auditions</span>}</Link></li>))}</ul>;

function AllClubs({ clubs, offices, q, wing, register, signedIn }: { clubs: ShownClub[]; offices: ShownClub[]; q: string; wing: string; register: boolean; signedIn: boolean }) {
  const has = (c: ShownClub) => (!wing || c.wing === wing) && (!q || `${c.name} ${c.tagline}`.toLowerCase().includes(q.toLowerCase())), shown = clubs.filter(has);
  return (
    <Page thing="flag" title="All clubs" intro={`Clubs and societies of ${COLLEGE.name}.`} action={signedIn ? <Link href="/clubs" className="btn btn-line">Just mine</Link> : undefined}>
      <form className="mb-4"><input type="hidden" name="all" value="1" />{wing && <input type="hidden" name="wing" value={wing} />}<SearchBox label="Search clubs" name="q" defaultValue={q} placeholder="Music, robots, writing" /></form>
      <div className="scroller mb-6 gap-2">{[["", "All"], ...Object.entries(WINGS)].map(([id, name]) => <Link key={id} href={`/clubs?${new URLSearchParams({ all: "1", ...(id && { wing: id }), ...(q && { q }) })}`} scroll={false} aria-current={id === wing ? "true" : undefined} className="chip">{name}</Link>)}</div>
      {shown.length ? <Rows clubs={shown} /> : <Empty>No club fits this. Try another word.</Empty>}
      {!q && !wing && offices.length > 0 && <div className="mt-10"><Section title="College offices"><Rows clubs={offices} /></Section></div>}
      {register && <p className="hint mt-10">Do you run a real club that is missing here? <Link href="/clubs/new" className="link">Ask the council to list it</Link>. It needs a faculty member in charge.</p>}
    </Page>
  );
}
