import Link from "next/link";
import type { ReactNode } from "react";
import { LiveRefresh } from "@/app/sports/live";
import { Sculpture } from "@/components/club";
import { surface } from "@/components/hub";
import { Icon } from "@/components/icons";
import { Empty, Section } from "@/components/ui";
import { getDb, type Fest } from "@/lib/db";
import { alertOf, days, nextUp, programme, share, span, type festsToday, type Slot } from "@/lib/fest-day";
import { festState } from "@/lib/fests";
import { clock, nowIST, shortDate } from "@/lib/format";

/** What the fest's team wants everyone to know today. */
export function FestMessage({ fest, className = "" }: { fest: Fest; className?: string }) {
  const text = alertOf(fest);
  return text && <p className={`flex items-start gap-3 rounded-inner bg-marker p-4.5 text-lg/6 font-semibold text-on-marker ${className}`}><Icon name="bell" /><span className="min-w-0 wrap-anywhere"><span className="sr-only">Message from the team: </span>{text}</span></p>;
}

/** One thing that is on right now, large enough to read while walking. */
function Now({ s, now, colour }: { s: Slot; now: string; colour: string }) {
  return (
    <li><Link href={s.href} style={surface(s.palette ?? colour)} className="tile p-5 md:p-7">
      <span className="display block max-w-[20ch] text-[2rem]/[1.02] font-bold tracking-[-.025em] wrap-anywhere md:text-5xl/[1]">{s.title}</span>
      <span className="mt-3 block text-xl/6 font-semibold wrap-anywhere">{s.venue}</span>
      <span className="mt-1 block">{s.end ? `Till ${clock(s.end)}, ${span(now, s.end)} left` : s.detail}</span>
      {s.end && <span aria-hidden className="mt-4 block h-1.5 overflow-hidden rounded-full bg-ink/25"><span className="block h-full rounded-full bg-ink" style={{ width: `${share(s, now) * 100}%` }} /></span>}
    </Link></li>
  );
}

const Row = ({ s, note }: { s: Slot; note?: ReactNode }) => (
  <li className="flex items-start gap-4">
    <span className={`display w-19 shrink-0 pt-0.5 text-[1.0625rem]/6 font-bold whitespace-nowrap tabular-nums ${s.state === "done" ? "text-soft" : ""}`}>{clock(s.at)}</span>
    <span className="min-w-0 flex-1"><Link href={s.href} className={`font-semibold wrap-anywhere after:absolute after:inset-0 ${s.state === "done" ? "text-soft" : ""}`}>{s.title}</Link>
      <span className="hint block wrap-anywhere">{s.venue}. {s.detail}</span>
      {(note || s.state !== "later" || s.mine) && <span className="mt-1.5 flex flex-wrap gap-1.5">{note && <span className="tag">{note}</span>}{s.state === "now" && <span className="tag tag-hot">On now</span>}{s.state === "done" && <span className="tag">Over</span>}{s.mine && s.state !== "done" && <span className="tag tag-good">You are going</span>}</span>}</span>
  </li>
);

/** On a fest day: what is on now, where, and what is next. Before it: the programme, day by day. */
export function FestDay({ fest, viewerId, asked, more }: { fest: Fest; viewerId: number | null; asked: unknown; more: ReactNode }) {
  const now = nowIST(), slots = programme(getDb(), viewerId, fest, now), on = slots.filter(s => s.state === "now"), next = nextUp(slots, now), { list, open } = days(slots, asked), today = festState(fest) === "on";
  return <>
    {(today || on.length > 0) && <>
      <LiveRefresh />
      <Section title="On now">{on.length ? <ul className="grid gap-3">{on.map(s => <Now key={s.key} s={s} now={now} colour={fest.palette} />)}</ul> : <Empty>{next.length ? "Nothing is on right now." : "Nothing more is planned."}</Empty>}</Section>
      {next.length > 0 && <Section title="Next"><ol className="rows">{next.map(s => <Row key={s.key} s={s} note={s.at.slice(0, 10) === now.slice(0, 10) ? `In ${span(now, s.at)}` : shortDate(s.at)} />)}</ol></Section>}
    </>}
    <div id="programme" className="scroll-mt-20"><Section title="Programme" more={more}>
      {list.length > 1 && <nav aria-label="Days" className="scroller mb-4 gap-2">{list.map(d => <Link key={d} href={`?day=${d}#programme`} scroll={false} aria-current={d === open ? "page" : undefined} className="chip">{shortDate(d)}</Link>)}</nav>}
      {list.length === 1 && <p className="mb-3 font-semibold">{shortDate(list[0])}</p>}
      {open ? <ol className="rows">{slots.filter(s => s.at.startsWith(open)).map(s => <Row key={s.key} s={s} />)}</ol> : <Empty>The programme comes here when the team announces it.</Empty>}
    </Section></div>
  </>;
}

/** The fest on Home, only on its own days. */
export function FestTile({ f: { fest, now: on, next, alert } }: { f: ReturnType<typeof festsToday>[number] }) {
  const s = on[0] ?? next;
  return (
    <section className="mb-8 md:mb-10">
      <Link href={`/fests/${fest.slug}`} style={surface(fest.palette)} className="tile min-h-56 p-5 md:min-h-64 md:p-7">
        <Sculpture club={fest} eager className="absolute -right-8 -bottom-7 size-48 object-contain md:right-4 md:size-64" sizes="16rem" />
        <span className="display relative block max-w-[72%] text-[2rem]/[1] font-bold tracking-[-.025em] md:text-5xl/[1]">{fest.name} is on</span>
        {s ? <span className="relative mt-4 block max-w-[58%]"><span className="block text-[.9375rem]/5">{on.length ? "On now" : s.at.slice(0, 10) === nowIST().slice(0, 10) ? `Next, at ${clock(s.at)}` : `Next, ${shortDate(s.at)}`}</span><b className="line-clamp-2 text-lg/6 font-semibold wrap-anywhere">{s.title}</b><span className="block text-[.9375rem]/5">{s.venue}</span></span>
          : <span className="relative mt-4 block max-w-[58%]">See the programme</span>}
        {on.length > 1 && <span className="relative mt-1.5 block text-[.9375rem]/5">and {on.length - 1} more</span>}
      </Link>
      {alert && <FestMessage fest={fest} className="mt-3" />}
    </section>
  );
}
