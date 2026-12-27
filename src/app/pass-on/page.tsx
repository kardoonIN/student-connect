import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { SearchBox } from "@/components/form";
import { Stage } from "@/components/hub";
import { OnlyConfirmed } from "@/components/plan";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { LISTING_KINDS, listings, myListings, type ListingKind } from "@/lib/listings";
import { isVerified } from "@/lib/permissions";
import { ItemTag } from "./item-tag";

export const metadata: Metadata = { title: "Pass it on" };
const LINE = "Lost, found, or something a junior can use next.";

export default async function PassOn({ searchParams }: PageProps<"/pass-on">) {
  const v = await getViewer(), db = getDb(), sp = await searchParams;
  if (!isVerified(v)) return (
    <div className="gutter pt-2 pb-16 md:pt-8"><Stage thing="pass" title="Pass it on" line={LINE} />
      <OnlyConfirmed v={v} thing="pass" next="/pass-on">Find what you lost, and give, lend or sell what you no longer need.</OnlyConfirmed></div>
  );
  const kind = typeof sp.kind === "string" && Object.hasOwn(LISTING_KINDS, sp.kind) ? sp.kind as ListingKind : undefined, q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const mine = myListings(db, v), list = listings(db, v, { kinds: kind && [kind], q }).filter(l => !l.mine);
  const grid = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4";
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="pass" title="Pass it on" line={LINE} action={<Link href="/pass-on/new" className="btn">Post something</Link>} />
      {mine.length > 0 && !q && !kind && <Section title="Your posts"><ul className={grid}>{mine.map(l => <li key={l.id}><ItemTag l={l} /></li>)}</ul></Section>}
      <Section title={kind ? LISTING_KINDS[kind] : "On campus now"}>
        <form action="/pass-on" className="mb-3">{kind && <input type="hidden" name="kind" value={kind} />}<SearchBox label="Search things" name="q" defaultValue={q} key={q} placeholder="ID card, cycle, calculator" /></form>
        <nav aria-label="Kind of post" className="scroller mb-5 snap-none gap-2">{[undefined, ...Object.keys(LISTING_KINDS) as ListingKind[]].map(k => {
          const s = new URLSearchParams({ ...(k && { kind: k }), ...(q && { q }) });
          return <Link key={k ?? ""} href={s.size ? `/pass-on?${s}` : "/pass-on"} replace scroll={false} aria-current={k === kind ? "page" : undefined} className="chip">{k ? LISTING_KINDS[k] : "All"}</Link>;
        })}</nav>
        {list.length ? <ul className={grid}>{list.map(l => <li key={l.id}><ItemTag l={l} /></li>)}</ul>
          : <Empty picture={<Thing name="pass" />} action={<Link href={kind ? `/pass-on/new?kind=${kind}` : "/pass-on/new"} className="btn btn-line">Post something</Link>}>
            {q ? `Nothing matches “${q}”. Try another word, or post it so others can help.` : "Nothing here right now. If you lost, found or no longer need something, post it."}</Empty>}
      </Section>
    </div>
  );
}
