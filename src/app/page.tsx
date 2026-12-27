import { COLLEGE } from "@/college/college";
import Form from "next/form";
import Link from "next/link";
import { ClubSwatch, ClubTile, Sculpture, Thing, type ThingName } from "@/components/club";
import { EventList } from "@/components/event-list";
import { SearchBox } from "@/components/form";
import { NoticeList } from "@/components/notice-list";
import { PersonCard } from "@/components/person";
import { PostCard } from "@/components/post";
import { Drift } from "@/components/drift";
import { ThingSwatch, tone } from "@/components/hub";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { clubsForMe } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { nowIST, plural } from "@/lib/format";
import { guide } from "@/lib/guide";
import { todos, upcomingEvents, visibleNotices, wallClubs, type Todo } from "@/lib/home";
import { suggestPeople } from "@/lib/people";
import { isCouncil, isVerified, type Viewer } from "@/lib/permissions";
import { feed } from "@/lib/posts";
import { myWeek } from "@/lib/today";
import { festsToday } from "@/lib/fest-day";
import { FestTile } from "./fests/[slug]/day";
import { ExamHome, ExamOffer } from "./exam-home";
import { inExams } from "@/lib/exam";

export default async function Home() {
  const v = await getViewer();
  return v ? <Dashboard v={v} /> : <Landing />;
}

// Where each sculpture floats around the headline: position and size in the hero, how far it moves with the pointer, and which way it flies as the page scrolls.
const FLOAT = [
  ["circuit", "neel", "left-[-8%] top-20 w-[37%] md:left-[3%] md:top-[12%] md:w-[19%]", 26, "-34vw -8vh"],
  ["petals", "mehndi", "right-[-9%] top-24 w-[39%] md:right-[4%] md:top-[9%] md:w-[20%]", 20, "34vw -10vh"],
  ["brush", "rose", "left-[33%] top-12 w-[31%] md:left-[31%] md:top-auto md:bottom-[4%] md:w-[12%]", 12, "-52vw -6vh"],
  ["tread", "brick", "left-[-4%] bottom-8 w-[32%] md:left-[10%] md:bottom-[7%] md:w-[17%]", 30, "-38vw -3vh"],
  ["strings", "gulal", "right-[-6%] bottom-7 w-[34%] md:right-[11%] md:bottom-[5%] md:w-[18%]", 24, "38vw -3vh"],
  ["bursts", "marigold", "left-[35%] bottom-2 w-[27%] md:left-auto md:right-[33%] md:bottom-[7%] md:w-[10%]", 16, "58vw -6vh"],
] as const;

function Landing() {
  const db = getDb(), clubs = wallClubs(db);
  const events = upcomingEvents(db, null, 30), notices = visibleNotices(db, null, 4);
  return (
    <>
      <section className="relative -mt-16 flex min-h-[calc(100svh-5rem)] flex-col items-center justify-center overflow-hidden px-5 pt-52 pb-44 text-center md:-mt-22 md:min-h-dvh md:py-0">
        {FLOAT.map(([texture, palette, place, pull, away], i) => (
          <Drift key={texture} pull={pull} className={`absolute ${place}`}>
            <div className="fly" style={{ "--away": away } as React.CSSProperties}><div className="[animation:rise_.9s_var(--ease-out)_backwards]" style={{ animationDelay: `${i * 70}ms` }}>
              <div className="[animation:bob_7s_ease-in-out_infinite]" style={{ animationDelay: `${-i * 1.3}s` }}><Sculpture club={{ texture, palette }} eager={i < 3} sizes="(min-width: 768px) 20vw, 43vw" /></div>
            </div></div>
          </Drift>
        ))}
        <h1 className="relative text-[clamp(2.5rem,1.1rem+6.2vw,6rem)]/[1] font-bold tracking-[-.025em]">Find your people<br />at {COLLEGE.name}</h1>
        <p className="relative mt-5 max-w-[30ch] text-lg text-soft md:max-w-[44ch] md:text-xl">Clubs and auditions, company for the train home, question papers, and a chat for your year, your class and your hostel.</p>
        <div className="relative mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/register" className="btn min-h-13 px-7 text-lg">Create your account</Link>
          <Link href="/signin" className="btn btn-line glass min-h-13 px-7 text-lg">Sign in</Link>
        </div>
        <Link href="/try" className="link relative mt-3 inline-flex min-h-11 items-center">Explore with sample data</Link>
      </section>

      <div className="gutter pt-12 md:pt-24">
        <Section title="Every club has its own world" more={<Link className="link" href="/clubs">All clubs</Link>}>
          <p className="-mt-1 mb-6 max-w-[52ch] text-soft md:text-lg">Open one, give it a spin, and see what they do. When auditions are open, you apply right there.</p>
          <ul className="scroller scroller-full gap-3 md:gap-4">
            {clubs.slice(0, 8).map(c => <li key={c.id}><ClubTile club={c} closes={c.closes} big swing className="h-96 w-72 md:h-112 md:w-84" /></li>)}
          </ul>
        </Section>

        <section className="mb-14 grid gap-3 md:mb-20 md:grid-cols-6 md:gap-4">
          <Feature className="md:col-span-4" thing="papers" title="Question papers in seconds" text="Search by subject, pick the year, open it. Every paper is checked before it appears." href="/study" cta="Look for a paper" wide />
          <Feature className="md:col-span-2" thing="chat" title="Ask a senior" text="Open channels for the campus, your year and every club." />
          <Feature className="md:col-span-2" thing="team" title="Find your team" text="Two people short for a hackathon or a match? Post it and pick who joins." />
          <Feature className="md:col-span-4" thing="people" title="Know people beyond your class" text="Find students by year, branch and interest, and seniors and alumni who offer help. You connect only when both agree." href="/people" cta="Find people" wide />
          <Feature className="md:col-span-2" thing="pass" title="Your campus pass" text="Your year, your clubs and your auditions in one place." />
          <Feature className="md:col-span-4" thing="train" title="Nobody travels alone" text="See who from your city takes the same train home, and who is free for a movie this weekend. You choose who sees your plan." href="/together" cta="See how" wide />
        </section>

        <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
          <Section title="Coming up on campus" more={<Link className="link" href="/events">All events</Link>}>
            {events.length ? <EventList events={events.slice(0, 5)} /> : <Empty>No events are planned in the next 30 days.</Empty>}
          </Section>
          <Section title="Notices for everyone">
            {notices.length ? <NoticeList notices={notices} /> : <Empty>No public notices right now.</Empty>}
          </Section>
        </div>
      </div>
    </>
  );
}

function Feature({ thing, title, text, href, cta, wide, className }: { thing: ThingName; title: string; text: string; href?: string; cta?: string; wide?: boolean; className: string }) {
  return (
    <article style={tone(thing)} className={`tile relative flex! ${wide ? "min-h-[25rem]" : "min-h-80"} flex-col justify-end p-6 md:min-h-84 md:p-8 ${className}`}>
      <Thing name={thing} small={false} className={`absolute ${wide ? "top-0 right-0 w-44 md:top-1/2 md:right-4 md:w-80 md:-translate-y-1/2" : "top-0 right-0 w-44 md:-top-1 md:-right-3 md:w-52"}`} />
      <h2 className={wide ? "max-w-[13ch] text-3xl md:text-4xl" : "max-w-[10ch] text-3xl"}>{title}</h2>
      <p className={`mt-2 ${wide ? "max-w-[34ch]" : "max-w-[26ch]"}`}>{text}</p>
      {href && <Link href={href} className="btn btn-line mt-5 self-start">{cta}</Link>}
    </article>
  );
}

type Action = readonly [thing: ThingName, label: string, href: string];
const actions = (v: Viewer): Action[] => [
  ["train", "Going home", "/journeys"], ["ticket", "Outings", "/outings"], ["papers", "Papers", "/study"], ["team", "Team up", "/team-up"],
  ...(v.user.kind === "student" ? [["house", "My hostel", "/hostel"], ["class", "My class", "/class"]] as const : [["people", "Find people", "/people"], ["chat", "Alumni chat", "/chat/alumni"]] as const),
  ["cap", "Ask seniors", "/chat/ask-seniors"], isCouncil(v) ? ["stamp", "Council", "/council"] : ["circle", "Close circle", "/circle"],
];

function Dashboard({ v }: { v: Viewer }) {
  const db = getDb(), hour = +nowIST().slice(11, 13), mine = JSON.parse(v.user.interests) as string[], ok = isVerified(v), start = guide(db, v);
  const todo = todos(db, v), exams = inExams(v), week = myWeek(db, v).slice(0, 4), [next, ...later] = week, notices = visibleNotices(db, v, 3), posts = feed(db, v, { limit: 4 }), people = suggestPeople(db, v);
  const events = upcomingEvents(db, v.user.id).filter(e => !e.mine).slice(0, 4), clubs = clubsForMe(db, v), stage = [...clubs.open, ...clubs.picked].slice(0, Math.max(clubs.open.length, 6));
  return (
    <div className="gutter pt-2 pb-12 md:pt-6">
      <div className="mb-6 grid gap-4 md:mb-8 md:grid-cols-[1fr_24rem] md:items-end">
        <h1 className="max-w-[calc(100vw-8.75rem)]! text-[1.0625rem]/5! tracking-[-.01em]! text-soft md:leading-none! md:max-w-none! md:text-[3.25rem]!">{hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,"} <span className="block truncate text-[2.25rem]/[1.1] tracking-[-.028em] text-ink md:inline md:text-[length:inherit]">{v.user.name.split(" ")[0]}</span></h1>
        <Form action="/search" role="search"><SearchBox name="q" label="Search Student Connect" placeholder="Clubs, people, papers" maxLength={80} autoComplete="off" /></Form>
      </div>

      {exams ? <ExamHome db={db} v={v} todo={todo} /> : <>
      <ExamOffer db={db} v={v} />
      {start.show && (
        <Link href="/start" style={tone("cap")} className="tile mb-8 flex! items-center gap-4 p-4 md:p-6">
          <Thing name="cap" className="size-18 shrink-0 md:size-24" />
          <span className="min-w-0 flex-1"><span className="display block text-xl/6 font-bold">{start.count ? "Finish setting up" : "Start here"}</span><span className="mt-1 block text-[.9375rem]/5">{plural(start.steps.length - start.count, "short step")} left. Clubs, people and chats then fit you.</span>
            <span aria-hidden className="mt-3 grid max-w-72 auto-cols-fr grid-flow-col gap-1.5">{start.steps.map(s => <span key={s.key} className={`h-1.5 rounded-full bg-ink ${s.done ? "" : "opacity-20"}`} />)}</span></span>
        </Link>
      )}
      {todo.length > 0 && <ul aria-label="Needs your attention" className="mb-4 grid gap-2.5 md:grid-cols-2 md:gap-4">{todo.map(t => <li key={t.text}><Live t={t} /></li>)}</ul>}

      {festsToday(db, v.user.id).map(f => <FestTile key={f.fest.id} f={f} />)}
      <div className="mb-10 grid items-start gap-3 md:mb-14 md:gap-4 lg:grid-cols-2">
        {ok && (
          <section>
            <h2 className="mb-3.5">Your week</h2>
            {next && <Link href={next.href} style={tone(next.thing)} className="tile min-h-52 p-5 md:min-h-60 md:p-7">
              <Thing name={next.thing} small={false} className="absolute -right-5 -bottom-6 w-44 md:w-56" />
              <span className="tag relative bg-ink/14">{next.now ? "Now" : next.when}</span>
              <b className="display relative mt-3 line-clamp-3 block max-w-[72%] text-[1.75rem]/8 font-bold wrap-anywhere md:text-4xl">{next.text}</b><span className="relative mt-2 block max-w-[58%]">{next.detail}</span>
            </Link>}
            {later.length > 0 && <ul className="rows mt-3">{later.map(r => (
              <li key={r.key} className="py-2!"><Link href={r.href} className="flex min-h-13 items-center gap-3.5 after:absolute after:inset-0">
                <ThingSwatch thing={r.thing} />
                <span className="min-w-0 flex-1"><b className="block font-semibold">{r.text}</b><span className="hint block">{r.now ? <span className="tag tag-hot mr-1.5">Now</span> : `${r.when}. `}{r.detail}</span></span>
              </Link></li>))}</ul>}
            {!next && <p className="card p-5 text-soft">Nothing yet. Say yes to an event, share your journey home, or join your hostel, and it shows here.</p>}
          </section>
        )}
        <nav aria-label="Quick actions" className={`mt-5 lg:mt-12 ${ok ? "" : "lg:col-span-2"}`}>
          <ul className="grid grid-cols-4 gap-x-2 gap-y-5 md:gap-y-8">
            {actions(v).map(([thing, label, href]) => (
              <li key={label}><Link href={href} className="group block text-center text-[.8125rem]/4 font-semibold md:text-[.9375rem]/5">
                <ThingSwatch thing={thing} className="mx-auto mb-2 size-17 transition-[scale] duration-500 ease-spring group-hover:scale-106 group-active:scale-90 md:size-24" />{label}
              </Link></li>
            ))}
          </ul>
        </nav>
      </div>

      {stage.length > 0 && (
        <Section title="Clubs for you" more={<Link className="link" href="/clubs">Clubs</Link>}>
          <ul className="scroller scroller-full gap-3 md:gap-4">
            {stage.map(c => <li key={c.id}><ClubTile club={c} closes={c.closes} big swing className="h-96 w-[78vw] max-w-80 md:h-112 md:w-84 md:max-w-none" /></li>)}
          </ul>
        </Section>
      )}

      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <Section title="From the clubs">
          {posts.length ? <div className="grid gap-3 md:gap-4">{posts.map(p => <PostCard key={p.id} post={p} />)}</div> : <Empty action={<Link href="/clubs" className="btn btn-line">See the clubs</Link>}>Nothing new yet. Follow a few clubs and their updates will show here.</Empty>}
        </Section>
        <div>
          <Section title="Coming up" more={<Link className="link" href="/events">All events</Link>}>
            {events.length ? <EventList events={events} /> : <Empty>No other events in the next two weeks.</Empty>}
          </Section>
          <Section title="Notices" more={<Link className="link" href="/notices">All notices</Link>}>
            {notices.length ? <NoticeList notices={notices} /> : <Empty>No notices for you right now.</Empty>}
          </Section>
        </div>
      </div>

      {people.length > 0 && (
        <Section title="People you may know" more={<Link className="link" href="/people">Find people</Link>}>
          <ul className="scroller scroller-full gap-3">{people.map(p => <li key={p.id} className="flex w-56"><PersonCard p={p} mine={mine} className="w-full" /></li>)}</ul>
        </Section>
      )}
      </>}
    </div>
  );
}

/** Something that is happening for this person right now. Shows how far an audition has come. */
function Live({ t }: { t: Todo }) {
  return (
    <Link href={t.href} className="flex min-h-19 items-center gap-3.5 rounded-card bg-marker p-3 pr-5 text-on-marker transition-[scale] duration-500 ease-spring active:scale-97">
      {t.club ? <ClubSwatch club={t.club} size={56} /> : <Thing name={t.href === "/council" || t.href === "/two-step" ? "stamp" : t.href === "/chat" ? "chat" : "people"} className="size-14" />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t.text}</span>{t.detail && <span className="block text-[.9375rem]/5 opacity-80">{t.detail}</span>}
        {t.step && <span aria-hidden className="mt-2 grid max-w-56 grid-cols-4 gap-1">{[1, 2, 3, 4].map(i => <span key={i} className={`h-1 rounded-full bg-on-marker ${i > t.step! ? "opacity-25" : ""}`} />)}</span>}
      </span>
    </Link>
  );
}
