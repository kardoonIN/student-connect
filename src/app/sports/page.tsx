import type { Metadata } from "next";
import Link from "next/link";
import { ClubSwatch } from "@/components/club";
import { Stage } from "@/components/hub";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { all, getDb, type Club } from "@/lib/db";
import { canRunMatches } from "@/lib/permissions";
import { comingMatches, liveMatches, results } from "@/lib/sports";
import { LiveRefresh } from "./live";
import { ComingList, LiveList, ResultList } from "./match-list";

export const metadata: Metadata = { title: "Sports" };

export default async function Sports() {
  const db = getDb(), v = await getViewer(), live = liveMatches(db), coming = comingMatches(db), done = results(db), runs = canRunMatches(v);
  const clubs = all<Pick<Club, "id" | "slug" | "name" | "palette" | "texture" | "tagline">>(db, "select id, slug, name, palette, texture, tagline from clubs where status = 'active' and wing = 'sports' order by name");
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="trophy" title="Sports" line="Matches, live scores and people to play with."
        action={<>{runs && <Link href="/sports/new" className="btn">Add a match</Link>}<Link href="/team-up?kind=Sports" className={runs ? "btn btn-line" : "btn"}>Find players</Link></>} />
      <div className="mx-auto max-w-2xl md:max-w-4xl">
        {live.length > 0 && <Section title="Live now"><LiveRefresh /><LiveList matches={live} /></Section>}
        <Section title="Coming up">{coming.length ? <ComingList matches={coming} /> : <Empty>No matches are planned right now. The sports council adds them here.</Empty>}</Section>
        {done.length > 0 && <Section title="Results"><ResultList matches={done.slice(0, 5)} />
          {done.length > 5 && <details className="mt-2"><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Older results</summary><ResultList matches={done.slice(5)} /></details>}</Section>}
        {clubs.length > 0 && <Section title="Sports clubs"><ul className="rows">{clubs.map(c => (
          <li key={c.id} className="relative flex items-center gap-3.5"><ClubSwatch club={c} /><div className="min-w-0"><Link href={`/clubs/${c.slug}`} className="font-semibold after:absolute after:inset-0">{c.name}</Link>{!c.tagline.startsWith("[") && <p className="hint">{c.tagline}</p>}</div></li>
        ))}</ul></Section>}
        <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Grounds and courts</summary>
          <p className="mt-1 max-w-prose">Which grounds are ready to play on is not confirmed yet, so ask the sports council. The college&apos;s 2025-26 placement brochure lists these as planned: a football ground, a cricket field, tennis, basketball and volleyball courts, a running track and an indoor hall.</p></details>
      </div>
    </div>
  );
}
