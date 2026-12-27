import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { HubTile } from "@/components/hub";
import { Empty, Page, PlaceRow } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { togetherLines } from "@/lib/hubs";

export const metadata: Metadata = { title: "Together" };

export default async function Together() {
  const v = await getViewer(), line = togetherLines(getDb(), v);
  const tile = (l: { text: string; live?: boolean }) => ({ line: l.text, live: l.live });
  return (
    <Page plain wide title="Together">
      {line ? <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <HubTile wide href="/journeys" thing="train" title="Going home" {...tile(line.journeys)} />
          <HubTile href="/outings" thing="ticket" title="Outings" {...tile(line.outings)} />
          <HubTile href="/people" thing="people" title="People" {...tile(line.people)} />
        </div>
        <div className="mt-6 grid items-start gap-4 md:mt-8 md:grid-cols-2">
          <ul className="rows">
            <PlaceRow href="/team-up" thing="team" title="Team up" {...tile(line.teams)} />
            <PlaceRow href="/pass-on" thing="pass" title="Pass it on" {...tile(line.passOn)} />
          </ul>
          <ul className="rows">
            <PlaceRow href="/circle" thing="circle" title="Close circle" {...tile(line.circle)} />
            <PlaceRow href="/birthdays" thing="cake" title="Birthdays" {...tile(line.birthdays)} />
          </ul>
        </div>
      </> : (
        <Empty picture={<Thing name="team" />} action={!v && <div className="flex flex-wrap gap-3"><Link href="/signin" className="btn">Sign in</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}>
          {v ? "This opens after the student council confirms your account." : "Travel home with people from your city, find company for a movie, build a team, or keep a circle of close friends. Sign in to start."}</Empty>
      )}
    </Page>
  );
}
