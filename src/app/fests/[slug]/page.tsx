import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Share } from "@/app/events/share";
import { LiveRefresh } from "@/app/sports/live";
import { ComingList, LiveList, ResultList } from "@/app/sports/match-list";
import { EventList } from "@/components/event-list";
import { ActionForm, Area, Submit } from "@/components/form";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { postingAs } from "@/lib/events";
import { AREAS, festBySlug, festState, myHelp, pastActivities } from "@/lib/fests";
import { upcomingEvents } from "@/lib/home";
import { checksFest, festPass, passesOpen } from "@/lib/passes";
import { canRunFest, canRunMatches, isVerified } from "@/lib/permissions";
import { festMatches } from "@/lib/sports";
import { offer, takeBack, takePass } from "../actions";
import { FestDay, FestMessage } from "./day";
import { FestHeader } from "./header";

export async function generateMetadata({ params }: PageProps<"/fests/[slug]">): Promise<Metadata> {
  const f = festBySlug(getDb(), (await params).slug);
  return { title: f?.name ?? "Fest", description: f?.tagline || undefined };
}

export default async function FestPage({ params, searchParams }: PageProps<"/fests/[slug]">) {
  const db = getDb(), v = await getViewer(), f = festBySlug(db, (await params).slug);
  if (!f) notFound();
  const team = canRunFest(v, f), events = upcomingEvents(db, v?.user.id ?? null, 500).filter(e => e.fest_id === f.id), matches = festMatches(db, f.id), help = myHelp(db, v, f.id), past = pastActivities(f.slug);
  const live = matches.filter(m => m.status === "live"), planned = matches.filter(m => m.status === "planned"), done = matches.filter(m => m.status === "done").reverse(), canAdd = v && postingAs(db, v, "events").length > 0;
  const dated = festState(f) !== "none", pass = dated ? festPass(db, v, f.id) : undefined, checks = f.passes && dated && checksFest(db, v, f);
  return (
    <>
      <FestHeader fest={f}>
        {pass ? <Link href={`/fests/${f.slug}/pass`} className="btn">Show my pass</Link>
          : passesOpen(f) && (!v ? <Link href={`/signin?next=/fests/${f.slug}`} className="btn">Sign in for a pass</Link> : isVerified(v) && <ActionForm action={takePass} quiet><input type="hidden" name="id" value={f.id} /><Submit>Get my pass</Submit></ActionForm>)}
        {checks && !team && <Link href={`/fests/${f.slug}/scan`} className="btn">Check passes</Link>}
        {team ? <Link href={`/fests/${f.slug}/team`} className="btn">Team page</Link> : <a href="#help" className="btn">Help run it</a>}
        <Share title={f.name} />
      </FestHeader>
      <div className="relative z-10 -mt-8 rounded-t-[2.25rem] bg-canvas pt-8 pb-16 [corner-shape:squircle] md:pt-14"><div className="gutter"><div className="mx-auto max-w-3xl">
        <FestMessage fest={f} className="mb-8" />
        {dated ? <FestDay fest={f} viewerId={v?.user.id ?? null} asked={(await searchParams).day} more={<>{canAdd && <Link className="link" href={`/events/new?fest=${f.slug}`}>Add an event</Link>}{canRunMatches(v) && f.wing === "sports" && <Link className="link ml-5" href={`/sports/new?fest=${f.slug}`}>Add a match</Link>}</>} /> : <>
        {live.length > 0 && <Section title="Live now"><LiveRefresh /><LiveList matches={live} /></Section>}
        <Section title="Programme" more={canAdd && <Link className="link" href={`/events/new?fest=${f.slug}`}>Add an event</Link>}>
          {events.length ? <EventList events={events} /> : <Empty>The programme comes here when the team announces it.</Empty>}
        </Section>
        {(planned.length > 0 || done.length > 0 || (canRunMatches(v) && f.wing === "sports")) && <Section title="Matches" more={canRunMatches(v) && <Link className="link" href={`/sports/new?fest=${f.slug}`}>Add a match</Link>}>
          <div className="grid gap-3">{planned.length > 0 && <ComingList matches={planned} />}{done.length > 0 && <ResultList matches={done} />}{!planned.length && !done.length && <Empty>No matches yet.</Empty>}</div>
        </Section>}</>}
        <Section title="About">
          {f.about && <p className="max-w-prose whitespace-pre-line">{f.about}</p>}
          {f.source && URL.canParse(f.source) && <p className="hint mt-3">From <a className="link" href={f.source} target="_blank" rel="noreferrer">{new URL(f.source).hostname.replace("www.", "")}</a>. The fest&apos;s team has not checked this yet.</p>}
          {past.length > 0 && <><h3 className="mt-6 mb-2.5">What it had in past years</h3><ul className="flex flex-wrap gap-2">{past.map(x => <li key={x} className="tag min-h-9 bg-paper px-4 text-[.9375rem]">{x[0].toUpperCase() + x.slice(1)}</li>)}</ul>
            <p className="hint mt-2.5">From college and student websites. Not checked by the fest&apos;s team yet.</p></>}
          {(f.website || f.instagram) && <p className="mt-4 flex flex-wrap gap-x-6">{f.website && <a className="link inline-flex min-h-11 items-center" href={f.website} target="_blank" rel="noreferrer">Website</a>}{f.instagram && <a className="link inline-flex min-h-11 items-center" href={f.instagram} target="_blank" rel="noreferrer">Instagram</a>}</p>}
        </Section>
        {!team && <div id="help" className="scroll-mt-4 md:scroll-mt-26"><Section title="Help run it">
          {!v ? <Empty action={<Link href={`/signin?next=/fests/${f.slug}`} className="btn">Sign in</Link>}>Students can offer to help with the stage, publicity, sponsors and more.</Empty>
            : help ? <div className="card p-5"><p className="font-semibold">{{ asked: "Your offer is with the team.", in: "You are a volunteer.", declined: "The team does not need more volunteers for your area this time." }[help.status]}</p><p className="hint mt-1">{AREAS[help.area]}{help.note && `. ${help.note}`}</p>
              {help.status !== "declined" && <ActionForm action={takeBack} className="mt-4"><input type="hidden" name="id" value={f.id} /><Submit className="btn-line btn-small" confirm="Take back your offer?">I can&apos;t help any more</Submit></ActionForm>}</div>
            : isVerified(v) && v.user.kind === "student" ? <ActionForm action={offer} draft={`help-${f.slug}`} className="grid gap-6"><input type="hidden" name="id" value={f.id} />
              <fieldset><legend className="label">What would you like to do?</legend><div className="flex flex-wrap gap-2">{Object.entries(AREAS).map(([id, text]) => <label key={id} className="chip bg-wash"><input type="radio" name="area" value={id} required className="sr-only" />{text}</label>)}</div></fieldset>
              <Area label="Anything the team should know? (optional)" name="note" rows={2} maxLength={300} hint="What you have done before, or when you are free. Only the team reads this." />
              <Submit className="sm:justify-self-start">Offer to help</Submit></ActionForm>
            : <Empty>{v.user.kind === "alumni" ? "Volunteers are current students." : "You can offer to help after the student council confirms your account."}</Empty>}
        </Section></div>}
      </div></div></div>
    </>
  );
}
