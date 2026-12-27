import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Avatar } from "@/components/avatar";
import { Sculpture } from "@/components/club";
import { EventList } from "@/components/event-list";
import { ActionForm, Submit } from "@/components/form";
import { NoticeList } from "@/components/notice-list";
import { PostCard } from "@/components/post";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { auditionsFor, isOpen, list, myApplication, roundsOf, type Mine } from "@/lib/auditions";
import { canSeeClub, clubBySlug, clubPeople, isFollowing } from "@/lib/clubs";
import { getDb, type Audition, type Club } from "@/lib/db";
import { isPlaceholder, longDate, plural } from "@/lib/format";
import { upcomingEvents } from "@/lib/home";
import { STAGES } from "@/lib/options";
import { canEditClub, canPostUpdate, isClubTeam, isCoordinator, isMember, isVerified, whyCannotApply, type Viewer } from "@/lib/permissions";
import { clubPosts } from "@/lib/posts";
import { timeline } from "@/lib/timeline";
import { follow, leave } from "./actions";
import { ClubHeader } from "./header";

const load = cache(async (slug: string) => {
  const v = await getViewer(), club = clubBySlug(getDb(), slug);
  if (!club || !canSeeClub(v, club)) notFound();
  return { v, club };
});

export async function generateMetadata({ params }: PageProps<"/clubs/[slug]">): Promise<Metadata> {
  const { club } = await load((await params).slug);
  return { title: club.name, description: isPlaceholder(club.tagline) ? undefined : club.tagline };
}

export default async function ClubPage({ params }: PageProps<"/clubs/[slug]">) {
  const { v, club } = await load((await params).slug);
  const db = getDb(), me = v?.user.id ?? null, live = club.status === "active", canEdit = live && canEditClub(v, club);
  const auditions = auditionsFor(db, club.id, me).map(a => ({ a, mine: me ? myApplication(db, me, a.id) : undefined }));
  const open = auditions.find(({ a }) => isOpen(a)), sent = auditions.find(({ mine }) => mine && mine.stage !== "withdrawn"), team = live && (canEdit || isClubTeam(v, club.id));
  const events = upcomingEvents(db, me, 365).filter(e => e.club_slug === club.slug);
  const notices = timeline(db, v, { club: club.id }, { limit: 5, only: "notice" }).items.flatMap(i => i.notice ?? []);
  const posts = live ? clubPosts(db, v, club.id, 6) : [], canPost = live && canPostUpdate(v, club.id), write = `/updates/new?club=${club.slug}`;
  const people = clubPeople(db, v, club.id);
  const fillIn = canEdit && <> <Link className="link" href={`/clubs/${club.slug}/manage/about`}>Write it now</Link></>;

  return (
    <>
      <ClubHeader club={club} closes={open?.a.closes_on} tagline={<>{isPlaceholder(club.tagline) ? "" : club.tagline}</>}>
        {sent && <Link href={`/clubs/${club.slug}/apply?a=${sent.a.id}`} className="btn px-8">My application</Link>}
        {open && !sent && !whyCannotApply(v, open.a, open.mine) && <Link href={`/clubs/${club.slug}/apply?a=${open.a.id}`} className="btn px-8">Apply now</Link>}
        {live && (v ? (
          <ActionForm action={follow} quiet>
            <input type="hidden" name="club" value={club.id} />
            {isFollowing(db, v.user.id, club.id)
              ? <Submit name="follow" value="0" className="btn-line" aria-label={`Following ${club.name}. Press to unfollow`}>Following</Submit>
              : <Submit name="follow" value="1" className="btn-line">Follow</Submit>}
          </ActionForm>
        ) : <Link href={`/signin?next=/clubs/${club.slug}`} className="btn">{open ? "Sign in to apply" : "Sign in to follow"}</Link>)}
        {team && <Link href={`/clubs/${club.slug}/manage`} className="btn btn-line">Club desk</Link>}
      </ClubHeader>

      <div className="relative z-10 -mt-8 rounded-t-[2.25rem] bg-canvas pt-8 pb-16 [corner-shape:squircle] md:pt-14"><div className="gutter">
        <Section title="About">
          {isPlaceholder(club.about) ? <p className="text-soft">{club.name} has not written this yet.{fillIn}</p> : <p className="max-w-prose whitespace-pre-line">{club.about}</p>}
          {club.source && <p className="hint mt-3">From {club.source}. The club has not checked this yet.{canEdit && <> <Link className="link" href={`/clubs/${club.slug}/manage/about`}>Check and edit it</Link></>}</p>}
        </Section>
        {live ? (
          <>
            <Section title="Auditions">
              {auditions.length
                ? <div className="rows">{auditions.map(({ a, mine }) => <AuditionRow key={a.id} v={v} club={club} a={a} mine={mine} />)}</div>
                : <Empty>No auditions are open right now. Follow {club.name} and you will get an alert when they open.</Empty>}
            </Section>
            {(canPost || posts.length > 0) && <div id="updates" className="scroll-mt-4 md:scroll-mt-26"><Section title="Updates" more={posts.length > 0 && <Link className="link" href={`/clubs/${club.slug}/updates`}>See all</Link>}>
              {canPost && posts.length > 0 && <Link className="btn mb-4" href={write}>Post an update</Link>}
              {posts.length
                ? <ul className="scroller items-start gap-3 md:gap-4">{posts.map(p => <li key={p.id} className={posts.length > 1 ? "w-[86%] sm:w-[calc((100%-.75rem)/2)] lg:w-[calc((100%-2rem)/3)]" : "w-full max-w-xl"}><PostCard post={p} /></li>)}</ul>
                : <Empty picture={<Sculpture club={{ palette: club.palette, texture: "megaphone" }} sizes="7rem" />} action={<Link className="btn" href={write}>Post the first update</Link>}>Show people what {club.name} does. Write about your last practice or something you built, and add a photo.</Empty>}
            </Section></div>}
            <Section title="How to join">
              <p className="max-w-prose whitespace-pre-line">{isPlaceholder(club.how_to_join) ? "Follow the club. You get an alert when auditions open, and you apply right here." : club.how_to_join}</p>
            </Section>
          </>
        ) : (
          <Section title={club.status === "pending" ? "Waiting for the General Secretary" : "Not listed"}>
            <Empty>{club.status === "pending"
              ? "The page goes live after the General Secretary checks it. The person who sent it gets an alert then. Until that time, only the two of them can see this page."
              : <>The General Secretary did not list this club. The person who sent it can correct the details and <Link className="link" href="/clubs/new">send it again</Link>.</>}</Empty>
            <h3 className="mt-6">Why it should be listed</h3>
            <p className="mt-1 max-w-prose whitespace-pre-line">{club.proposal_note}</p>
          </Section>
        )}

        <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            {live && <Section title="Coming up">
              {events.length ? <EventList events={events} /> : <Empty>No events are planned yet.</Empty>}
            </Section>}
            {live && <Section title="Notices" more={notices.length > 0 && <Link className="link" href={`/clubs/${club.slug}/updates`}>See all</Link>}>
              {notices.length ? <NoticeList notices={notices} /> : <Empty>No notices from {club.name} right now.</Empty>}
            </Section>}
          </div>
          {live && <div>
            <Section title="People">
              <People people={people} open={isVerified(v)} />
            </Section>
            <Section title="Talk to the club">
              <ul className="rows">
                <li><Link className="link" href={`/chat/${club.slug}`}>Open chat</Link><p className="hint">Ask {club.name} anything. Every confirmed student and alumni can join.</p></li>
                {isMember(v, club.id) && <li><Link className="link" href={`/chat/${club.slug}-members`}>Members&apos; chat</Link><p className="hint">Only for {club.name} members.</p></li>}
                {club.instagram && <li><a className="link" href={club.instagram} rel="noopener nofollow">Instagram</a></li>}
                {club.website && <li><a className="link" href={club.website} rel="noopener nofollow">Website</a></li>}
              </ul>
              {isMember(v, club.id) && !isCoordinator(v, club.id) && <ActionForm action={leave} className="mt-4"><input type="hidden" name="club" value={club.id} /><Submit className="btn-danger btn-small" confirm={`Leave ${club.name}? You lose the members' chat.`}>Leave the club</Submit></ActionForm>}
            </Section>
          </div>}
        </div>
      </div></div>
    </>
  );
}

type Shown = ReturnType<typeof clubPeople>;
/** Coordinators by name for everyone. Members by number, and by name inside the club. Names open a profile for confirmed people. */
function People({ people: { coordinators, count, members }, open }: { people: Shown; open: boolean }) {
  const row = (m: Shown["members"][number], title: string) => <>
    <Avatar id={m.user_id} name={m.name} />
    <span className="min-w-0">{open ? <Link href={`/people/${m.user_id}`} className="block font-semibold after:absolute after:inset-0">{m.name}</Link> : <b className="block font-semibold">{m.name}</b>}<span className="hint block">{m.title ?? title}</span></span>
  </>;
  return (
    <ul className="rows">
      {coordinators.map(m => <li key={m.id} className="relative flex items-center gap-3">{row(m, "Coordinator")}</li>)}
      {!coordinators.length && <li className="text-soft">No coordinator has joined yet. The student council can add one.</li>}
      <li>{members.length ? (
        <details className="group">
          <summary className="flex min-h-11 list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex -space-x-3.5 *:ring-3 *:ring-paper">{members.slice(0, 4).map(m => <Avatar key={m.id} id={m.user_id} name={m.name} />)}</span>
            <b className="flex-1 font-semibold">{plural(count, "member")}</b>
            <span className="tag min-h-9 px-3.5"><span className="group-open:hidden">Names</span><span className="hidden group-open:inline">Close</span></span>
          </summary>
          <ul className="mt-4 grid gap-3">{members.map(m => <li key={m.id} className="relative flex items-center gap-3">{row(m, "Member")}</li>)}</ul>
        </details>
      ) : <span className="text-soft">{count ? plural(count, "member") : "No members on Student Connect yet"}</span>}</li>
    </ul>
  );
}

/** One audition in short. The full story, the form and the pass live on its own page. */
function AuditionRow({ v, club, a, mine }: { v: Viewer | null; club: Club; a: Audition; mine?: Mine }) {
  const sent = mine && mine.stage !== "withdrawn", why = whyCannotApply(v, a, mine), href = `/clubs/${club.slug}/apply?a=${a.id}`, roles = list(a.roles), rounds = roundsOf(a);
  return (
    <article className="grid gap-5 py-3 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <h3 className="text-xl">{a.title}</h3>
        <p className="mt-1 text-soft">{roles.slice(0, 5).join(", ")}{roles.length > 5 && ` and ${roles.length - 5} more`}</p>
        <p className="mt-2">{isOpen(a) ? <>Apply by <b>{longDate(a.closes_on)}</b>. </> : "Applications are closed. "}{plural(rounds.length, "round")}: {rounds.map(r => r.name).join(", then ")}.</p>
      </div>
      {sent ? <Link href={href} className="btn">My application<span className="tag bg-paper text-ink">{STAGES[mine.stage]}</span></Link>
        : !v ? <Link href={`/signin?next=${encodeURIComponent(href)}`} className="btn">Sign in to apply</Link>
          : why ? <p className="max-w-64 font-semibold">{why}</p> : <Link href={href} className="btn min-h-13 px-10 text-lg">Apply now</Link>}
    </article>
  );
}
