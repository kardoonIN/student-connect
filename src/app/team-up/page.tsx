import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { Stage } from "@/components/hub";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { askedTeams, isLooking, myTeams, openTeams, TEAM_KINDS } from "@/lib/teams";
import { placesLeft, TeamCard, TeamMark, TeamTag } from "./team-card";

export const metadata: Metadata = { title: "Team up" };

export default async function TeamUp({ searchParams }: PageProps<"/team-up">) {
  const v = await getViewer(), db = getDb(), asked = (await searchParams).kind, kind = TEAM_KINDS.find(k => k === asked);
  const mine = v ? [...myTeams(db, v), ...askedTeams(db, v)].sort((a, b) => b.waiting - a.waiting) : [], all = openTeams(db, v, { kind }).filter(t => !t.mine);
  const isToday = (t: typeof all[number]) => t.kind === "Sports" && t.closes_on === todayIST(), now = all.filter(isToday), open = all.filter(t => !isToday(t));
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="team" title="Team up" line="Find people for a hackathon, a project, a study group or a match." action={
        isVerified(v) ? <><Link href="/team-up/new" className="btn">Start a team</Link><Link href="/team-up/new?today=1" className="btn btn-line">Players for today</Link></>
          : v ? <p className="max-w-prose font-semibold">You can join and start teams after the student council confirms your account.</p>
          : <><Link href="/signin?next=/team-up" className="btn">Sign in to join</Link><Link href="/register" className="btn btn-line">Create your account</Link></>} />

      {mine.length > 0 && (
        <Section title="Your teams">
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4">{mine.map(t => (
            <li key={t.id} className="card relative flex items-center gap-3.5 p-3 pr-4 transition-[scale] duration-500 ease-spring active:scale-97">
              <TeamMark kind={t.kind} size={56} />
              <div className="min-w-0 flex-1"><Link href={`/team-up/${t.id}`} className="line-clamp-2 leading-5.5 font-semibold after:absolute after:inset-0 after:rounded-card">{t.title}</Link>
                <p className="hint">{t.left > 0 && !isLooking(t) ? "Closed" : placesLeft(t)}</p></div>
              <TeamTag team={t} />
            </li>
          ))}</ul>
        </Section>
      )}

      {now.length > 0 && <Section title="Players needed today"><ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">{now.map(t => <li key={t.id}><TeamCard team={t} /></li>)}</ul></Section>}

      <Section title="Looking for people">
        <nav aria-label="Kind of team" className="scroller mb-4 snap-none gap-2 md:mb-6">
          {[undefined, ...TEAM_KINDS].map(k => <Link key={k ?? ""} href={k ? `/team-up?kind=${k}` : "/team-up"} scroll={false} replace aria-current={k === kind ? "page" : undefined} className="chip">{k ?? "All"}</Link>)}
        </nav>
        {!isVerified(v) && all.length > 0 && <p className="mb-4 max-w-prose text-soft">Who is in a team and what they need shows only to people with a confirmed account.</p>}
        {open.length ? <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">{open.map(t => <li key={t.id}><TeamCard team={t} /></li>)}</ul>
          : <Empty picture={<Thing name="people" />} action={isVerified(v) && <Link href="/team-up/new" className="btn btn-line">Start a team</Link>}>
            {kind ? `No ${kind === "Other" ? "other" : kind.toLowerCase()} team is looking for people right now.` : "No one else is looking for people right now."} Start one and others can ask to join.</Empty>}
      </Section>
    </div>
  );
}
