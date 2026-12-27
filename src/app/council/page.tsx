import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HubTile, Stage } from "@/components/hub";
import { NoAccess, RowLink, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural } from "@/lib/format";
import { councilCounts, QUEUES } from "@/lib/home";
import { canSeeAuditLog, canSeePosts, isCouncil, isHead } from "@/lib/permissions";

export const metadata: Metadata = { title: "Council" };

/** The council's in-tray. Each queue that has something is one big number; everything else stays small. */
export default async function Council({ searchParams }: PageProps<"/council">) {
  const { tab, who } = await searchParams;
  // Alerts sent earlier still point to the old addresses.
  if (typeof tab === "string") redirect(typeof who === "string" ? `/council/help?who=${encodeURIComponent(who)}` : tab === "roles" ? "/council/roles" : `/council/${encodeURIComponent(tab)}`);
  const v = await getViewer();
  // A mess secretary can open the posts of their hostel, and Back from there leads here.
  if (v && !isCouncil(v) && canSeePosts(v)) redirect("/hostel/desk");
  if (!v || !isCouncil(v)) return <NoAccess>This page is for the General Secretaries, Joint Secretaries and the platform admin.</NoAccess>;
  const counts = councilCounts(getDb(), v), keys = Object.keys(QUEUES) as (keyof typeof QUEUES)[], total = keys.reduce((n, k) => n + counts[k], 0);
  const waiting = keys.filter(k => counts[k]), clear = keys.filter(k => !counts[k]);
  return (
    <div className="gutter pt-2 pb-16 md:pt-6">
      <Stage thing="stamp" title="Council" line={total ? `${plural(total, "thing waits", "things wait")} for your answer.` : "Nothing is waiting for you."} />
      {waiting.length > 0 && (
        <Section title="Waiting for you">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">{waiting.map(k => (
            <li key={k} className="contents">
              <Link href={`/council/${k}`} className="tile bg-paper p-5">
                <span aria-hidden className="display block text-6xl/none font-bold tracking-[-.025em] tabular-nums">{counts[k]}</span>
                <span aria-hidden className="mt-4 block font-semibold">{QUEUES[k][0]}</span><span className="sr-only">{plural(counts[k], QUEUES[k][1])} waiting</span>
              </Link>
            </li>
          ))}</ul>
        </Section>
      )}
      {clear.length > 0 && <Section title="All clear"><div className="flex flex-wrap gap-2">{clear.map(k => <Link key={k} href={`/council/${k}`} className="chip">{QUEUES[k][0]}</Link>)}</div></Section>}
      <Section title="Look after the council">
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <HubTile href="/council/roles" thing="people" title="Posts and people" line="Who holds which post now" />
          <ul className="rows self-start">
            <RowLink href="/council/halls" title="Halls" note="Every hall with all its names" />
            {isHead(v) && <RowLink href="/council/help" title="Help or suspend someone" note="New password link, suspend or restore" />}
            {canSeeAuditLog(v) && <RowLink href="/council/record" title="Activity log" note="Every decision and change of post" />}
          </ul>
        </div>
      </Section>
    </div>
  );
}
