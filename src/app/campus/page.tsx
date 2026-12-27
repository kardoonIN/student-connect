import type { Metadata } from "next";
import { ClubRing } from "@/components/club";
import { HubTile } from "@/components/hub";
import { Page, PlaceRow } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { hasClass } from "@/lib/class";
import { getDb } from "@/lib/db";
import { clubsForMe } from "@/lib/clubs";
import { campusLines } from "@/lib/hubs";
import { isCouncil } from "@/lib/permissions";

export const metadata: Metadata = { title: "Campus" };

export default async function Campus() {
  const db = getDb(), v = await getViewer(), line = campusLines(db, v), { mine, open } = clubsForMe(db, v), rings = [...mine, ...open];
  const tile = (l: { text: string; live?: boolean }) => ({ line: l.text, live: l.live });
  return (
    <Page plain wide title="Campus">
      {rings.length > 0 && <nav aria-label="Your clubs and open auditions" className="mb-6 md:mb-8"><ul className="scroller scroller-full snap-none gap-1.5 md:gap-3">{rings.map(c => <li key={c.id}><ClubRing club={c} live={!!c.closes} /></li>)}</ul></nav>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <HubTile wide href="/clubs" thing="flag" title="Clubs" {...tile(line.clubs)} />
        <HubTile href="/events" thing="calendar" title="Events" {...tile(line.events)} />
        <HubTile href="/fests" thing="fest" title="Fests" {...tile(line.fests)} />
      </div>
      <div className="mt-6 grid items-start gap-4 md:mt-8 md:grid-cols-2">
        <ul className="rows">
          {isCouncil(v) && <PlaceRow href="/council" thing="stamp" title="Council" {...tile(line.council)} />}
          <PlaceRow href="/sports" thing="trophy" title="Sports" {...tile(line.sports)} />
          <PlaceRow href="/hostel" thing="house" title="My hostel" {...tile(line.hostel)} />
          {hasClass(v) && <PlaceRow href="/class" thing="class" title="My class" line={line.class.text} />}
        </ul>
        <ul className="rows">
          <PlaceRow href="/placements" thing="cap" title="Placements" line="Companies and packages" />
          <PlaceRow href="/notices" thing="bell" title="Notices" line="From the council and your clubs" />
          <PlaceRow href="/help" thing="chat" title="Help" line="Emergency numbers and complaints" />
        </ul>
      </div>
    </Page>
  );
}
