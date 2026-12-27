import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { tone } from "@/components/hub";
import { Empty, NoAccess, Page, PlaceRow, Section } from "@/components/ui";
import { clubAuditions, isOpen, stageCounts } from "@/lib/auditions";
import { bookLine } from "@/lib/book";
import { members } from "@/lib/clubs";
import { one, type DB } from "@/lib/db";
import { isPlaceholder, longDate, plural } from "@/lib/format";
import { STAGES } from "@/lib/options";
import { canEditClub, canInClub, canManageMembers, canPostUpdate, canRunAuditions, isClubTeam } from "@/lib/permissions";
import { desk } from "./load";

export const metadata: Metadata = { title: "Club desk" };

/** Everything this person may do for the club, and nothing else. The biggest job comes first. */
export default async function Desk({ params }: PageProps<"/clubs/[slug]/manage">) {
  const { slug, v, db, club } = await desk(params), at = `/clubs/${slug}/manage`;
  const page = canEditClub(v, club);
  if (!isClubTeam(v, club.id) && !page) return <NoAccess>Only the team of {club.name} can open its desk. A coordinator can add you to the core team.</NoAccess>;
  const team = members(db, club.id), auditions = canRunAuditions(v, club.id), missing = [club.tagline, club.about, club.how_to_join].filter(isPlaceholder).length;
  return (
    <Page wide mark={club} title={club.name} action={<Link href={`/clubs/${slug}`} className="link inline-flex min-h-11 items-center">See the club page</Link>}>
      {auditions && <AuditionsCard db={db} v={v} clubId={club.id} at={`${at}/auditions`} />}
      <div className="mt-6 grid items-start gap-4 md:mt-8 md:grid-cols-2">
        <ul className="rows empty:hidden">
          {canPostUpdate(v, club.id) && <PlaceRow href={`/updates/new?club=${slug}`} thing="flag" title="Post an update" line="A photo or a few words for your followers" />}
          {canInClub(v, club.id, "events") && <PlaceRow href={`/events/new?club=${slug}`} thing="calendar" title="Post an event" line={nextEvent(db, club.id)} />}
          {canPostUpdate(v, club.id) && <PlaceRow href={`/notices/new?club=${slug}`} thing="bell" title="Write a notice" line="For members or for everyone who follows you" />}
        </ul>
        <ul className="rows empty:hidden">
          {canManageMembers(v, club.id) && <PlaceRow href={`${at}/team`} thing="people" title="Team" line={`${plural(team.length, "person", "people")}. Titles, core team, new members`} />}
          {isClubTeam(v, club.id) && <PlaceRow href={`${at}/book`} thing="class" title="Handover book" line={bookLine(db, v, club.id)} />}
          {page && <PlaceRow href={`${at}/about`} thing="papers" title="Club page" line={club.source ? "Check the text we collected" : missing ? `${plural(missing, "part")} still empty` : "Text, colour, sculpture and links"} />}
        </ul>
      </div>
      {!auditions && page && <div className="mt-10"><Section title="Auditions in numbers"><Numbers rows={stageCounts(db, club.id)} club={club.name} /></Section></div>}
    </Page>
  );
}

function AuditionsCard({ db, v, clubId, at }: { db: DB; v: Parameters<typeof clubAuditions>[1]; clubId: number; at: string }) {
  const all = clubAuditions(db, v, clubId), open = all.find(isOpen) ?? all.find(a => !a.draft && a.waiting > 0), draft = all.find(a => a.draft);
  return (
    <section className="tile min-h-56 p-5 md:min-h-64 md:p-8" style={tone("ticket")}>
      <Thing name="ticket" small={false} className="absolute -right-2 bottom-0 w-40 md:right-6 md:w-60" />
      <h2 className="relative text-2xl md:text-3xl">Auditions</h2>
      {open ? <>
        <p className="relative mt-1 max-w-[26ch] text-lg/6">{plural(open.applied, "application")}{open.waiting ? <>, <b>{open.waiting} new</b></> : ""}. {isOpen(open) ? `Open till ${longDate(open.closes_on)}.` : "Closed."}</p>
        <div className="relative mt-5 flex max-w-[70%] flex-wrap gap-2.5"><Link href={`${at}/${open.id}`} className="btn">Review people</Link><Link href={at} className="btn btn-line">All auditions</Link></div>
      </> : <>
        <p className="relative mt-1 max-w-[26ch] text-lg/6">{draft ? "You have a draft that is not open yet." : "Start from a ready form for your kind of club and change what you like."}</p>
        <div className="relative mt-5 flex max-w-[70%] flex-wrap gap-2.5"><Link href={draft ? `${at}/${draft.id}/edit` : `${at}/new`} className="btn">{draft ? "Finish the draft" : "Open an audition"}</Link>{all.length > 0 && <Link href={at} className="btn btn-line">All auditions</Link>}</div>
      </>}
    </section>
  );
}

function nextEvent(db: DB, clubId: number) {
  const e = one<{ title: string; starts_at: string }>(db, "select title, starts_at from events where club_id = ? and status = 'approved' and ends_at >= strftime('%Y-%m-%dT%H:%M', 'now', '+330 minutes') order by starts_at limit 1", clubId);
  return e ? `Next: ${e.title}, ${longDate(e.starts_at)}` : "Nothing is planned yet";
}

function Numbers({ rows, club }: { rows: ReturnType<typeof stageCounts>; club: string }) {
  return <>
    {rows.length ? <ul className="rows">{rows.map(c => <li key={c.stage} className="flex justify-between"><span>{STAGES[c.stage]}</span><b>{c.n}</b></li>)}</ul> : <Empty>Nobody has applied yet.</Empty>}
    <p className="hint mt-3">Only the audition team of {club} can read applications. The council sees numbers.</p>
  </>;
}
