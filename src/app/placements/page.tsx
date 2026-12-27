import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Thing } from "@/components/club";
import { SearchBox } from "@/components/form";
import { Stage } from "@/components/hub";
import { OnlyConfirmed } from "@/components/plan";
import { Empty, RowLink, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural, whoLine } from "@/lib/format";
import { isVerified, type Viewer } from "@/lib/permissions";
import { BROCHURE, BTECH, BY_BRANCH, CELL_SITE, COMPANIES, LATEST, POLICY, RECRUITERS, RULES, SESSIONS, SOURCES, SOURCES_NOTE, type CompanySet } from "@/lib/placement-facts";
import { payText, sharedPlacements } from "@/lib/placements";

export const metadata: Metadata = { title: "Placements", description: "Where students got placed, by year, branch and company." };

const TABS = { figures: "Figures", companies: "Companies", seniors: "Seniors", rules: "Rules" } as const;
type Tab = keyof typeof TABS;
const word = (x: string | string[] | undefined, max = 60) => typeof x === "string" ? x.trim().slice(0, max) : "";

export default async function Placements({ searchParams }: PageProps<"/placements">) {
  const v = await getViewer(), sp = await searchParams, show = word(sp.show), tab: Tab = Object.hasOwn(TABS, show) ? show as Tab : "figures";
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto max-w-2xl">
      <Stage thing="cap" title="Placements" line="Where our students got placed, and what they were offered." />
      <nav aria-label="Placements" className="segments mb-8">{(Object.keys(TABS) as Tab[]).map(t => (
        <Link key={t} href={t === "figures" ? "/placements" : `/placements?show=${t}`} replace scroll={false} aria-current={t === tab ? "page" : undefined}>{TABS[t]}</Link>
      ))}</nav>
      {tab === "figures" ? <Figures /> : tab === "companies" ? <Companies set={word(sp.set)} /> : tab === "seniors" ? <Seniors v={v} q={word(sp.q)} mine={sp.branch === "mine"} /> : <Rules />}
    </div></div>
  );
}

/** One row of a bar list. The number is always written, so the bar is only for the eye. */
const Bar = ({ name, value, max, note }: { name: string; value: number; max: number; note?: ReactNode }) => (
  <li>
    <p className="flex items-baseline justify-between gap-4"><span className="font-semibold">{name}</span><span className="font-semibold tabular-nums">{value}</span></p>
    <span aria-hidden className="mt-1.5 block h-2 rounded-r-[4px] bg-ink" style={{ width: `${value / max * 100}%` }} />
    {note && <p className="hint mt-1.5">{note}</p>}
  </li>
);
const Out = ({ href, title, note }: { href: string; title: string; note?: string }) => (
  <li><a href={href} target="_blank" rel="noreferrer" className="font-semibold after:absolute after:inset-0">{title}<span className="sr-only"> (opens in a new tab)</span></a>{note && <p className="hint">{note}</p>}</li>
);

function Figures() {
  const facts: [string, string][] = [["Highest package", `${LATEST.highest} LPA`], ["Average package", `${LATEST.average} LPA`], ["Companies visited", LATEST.companies], ["Offers from abroad", String(LATEST.abroad)]];
  return (
    <>
      <Section title={`Session ${LATEST.session}`}>
        <div className="card p-6 md:p-8">
          <p><span className="display block text-6xl font-bold tracking-tight">{LATEST.placed}</span>students placed</p>
          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">{facts.map(([k, n]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="hint">{k}</dt><dd className="display text-2xl font-bold tracking-tight">{n}</dd></div>)}</dl>
        </div>
        <p className="hint mt-3 px-1">LPA means lakh rupees a year. A few very high offers can pull an average up, so look at the BTech median below too.</p>
      </Section>
      <Section title="Job offers by year"><ul className="rows">{SESSIONS.map(s => (
        <Bar key={s.session} name={s.session} value={s.offers} max={SESSIONS[0].offers} note={s.highest && `Highest ${s.highest} LPA, average about ${s.average} LPA`} />
      ))}</ul></Section>
      <Section title={`Placed by branch, ${LATEST.session}`}><ul className="rows">{BY_BRANCH.map(([name, n]) => <Bar key={name} name={name} value={n} max={BY_BRANCH[0][1]} />)}</ul></Section>
      <Section title="BTech students">
        <p className="mb-3.5 text-soft">What the institute reported to the government ranking, NIRF. Half of the placed students got more than the median, and half got less.</p>
        <ul className="rows">{BTECH.map(y => (
          <li key={y.session} className="flex items-center justify-between gap-4"><p><b className="font-semibold">{y.session}</b><span className="hint block">{y.placed} placed out of {y.graduated} who graduated</span></p>
            <p className="shrink-0 text-right"><b className="font-semibold tabular-nums">{y.median.toFixed(2)} LPA</b><span className="hint block">median</span></p></li>
        ))}</ul>
        <p className="hint mt-3 px-1">The others are not all without work. Some went for higher studies, and some may not have taken part in placements.</p>
      </Section>
      <Sources />
    </>
  );
}

function Sources() {
  return (
    <Section title="Where these figures come from">
      <ul className="rows">{SOURCES.map(s => <Out key={s.name} href={s.href} title={s.name} note={s.note} />)}</ul>
      <p className="hint mt-3 px-1">{SOURCES_NOTE}</p>
    </Section>
  );
}

function Companies({ set: raw }: { set: string }) {
  const set: CompanySet = Object.hasOwn(COMPANIES, raw) ? raw as CompanySet : "latest", c = COMPANIES[set], intern = set === "interns";
  return (
    <>
      <nav aria-label="Which companies" className="scroller mb-5 snap-none gap-2">{(Object.keys(COMPANIES) as CompanySet[]).map(k => (
        <Link key={k} href={`/placements?show=companies&set=${k}`} replace scroll={false} aria-current={k === set ? "page" : undefined} className="chip">{COMPANIES[k].name}</Link>
      ))}</nav>
      <Section title={intern ? "Internships" : `Companies, ${c.name}`} more={<span className="hint">{c.pay}</span>}>
        <ul className="rows">{c.rows.map(([name, n, pay]) => (
          <li key={name} className="flex items-center justify-between gap-4"><p className="min-w-0"><b className="font-semibold">{name}</b><span className="hint block">{plural(n, intern ? "intern" : "student")}</span></p><b className="shrink-0 text-right font-semibold tabular-nums">{pay}</b></li>
        ))}</ul>
        <p className="hint mt-3 px-1">The <a href={BROCHURE} target="_blank" rel="noreferrer" className="link">official brochure</a> names only these companies, under the title &ldquo;Our achievers&rdquo;{intern ? ", and gives no year for the internships" : `. For comparison, the average package in ${LATEST.session} was ${LATEST.average} LPA`}.</p>
      </Section>
      <Section title="Companies that came before">
        <p className="card p-5 leading-7 md:p-7">{RECRUITERS.join(", ")}.</p>
        <p className="hint mt-3 px-1">It does not mean that they come every year.</p>
      </Section>
    </>
  );
}

function Seniors({ v, q, mine }: { v: Viewer | null; q: string; mine: boolean }) {
  if (!isVerified(v)) return <OnlyConfirmed v={v} thing="cap" next="/placements?show=seniors">See where seniors got placed, how they were selected and what they advise.</OnlyConfirmed>;
  const list = sharedPlacements(getDb(), v, { q, branch: mine ? v.user.branch : "" }), link = (m: boolean) => `/placements?${new URLSearchParams({ show: "seniors", ...(q && { q }), ...(m && { branch: "mine" }) })}`;
  return (
    <Section title="Told by students and alumni" more={<Link href="/placements/share" className="btn btn-small">Share yours</Link>}>
      <form action="/placements" className="mb-3"><input type="hidden" name="show" value="seniors" />{mine && <input type="hidden" name="branch" value="mine" />}<SearchBox key={q} label="Search companies and roles" name="q" defaultValue={q} placeholder="Company or role" maxLength={60} autoComplete="off" /></form>
      <nav aria-label="Whose placements" className="mb-5 flex gap-2"><Link href={link(false)} replace scroll={false} aria-current={mine ? undefined : "page"} className="chip">All branches</Link><Link href={link(true)} replace scroll={false} aria-current={mine ? "page" : undefined} className="chip">{v.user.branch}</Link></nav>
      {list.length ? <><ul className="rows">{list.map(p => <RowLink key={p.id} href={`/placements/${p.id}`} title={`${p.company}${p.pay === null ? "" : `, ${payText(p)}`}`} note={<>{p.role}, {p.year}<span className="block">{p.mine ? "You" : p.owner.name}, {whoLine(p.owner)}</span></>} />)}</ul>
        <p className="hint mt-3 px-1">The placement cell has not checked these.</p></>
        : <Empty picture={<Thing name="cap" />} action={<Link href={q || mine ? "/placements?show=seniors" : "/placements/share"} className="btn btn-line">{q || mine ? "See all" : "Share your placement"}</Link>}>{q || mine ? "Nobody has shared a placement like this yet." : "Nobody has shared a placement yet. If you have an offer, tell juniors how you got it."}</Empty>}
    </Section>
  );
}

function Rules() {
  return (
    <>
      <Section title="In short"><dl className="rows">{RULES.map(([k, text]) => <div key={k}><dt className="font-semibold">{k}</dt><dd className="mt-0.5 text-soft">{text}</dd></div>)}</dl></Section>
      <Section title="Read the official words"><ul className="rows"><Out href={POLICY} title="Student placement policy" note="Ask the cell if a newer one applies to you." /><Out href={CELL_SITE} title="Training and Placement Cell" note="The official site" /></ul></Section>
    </>
  );
}
