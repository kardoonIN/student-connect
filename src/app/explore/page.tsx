import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { SearchBox } from "@/components/form";
import { ThingSwatch } from "@/components/hub";
import { Empty, Page, RowLink, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { featuresFor, GROUPS, newFeatures, type Feature } from "@/lib/features";
import { plural, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "What you can do here", description: "Every tool of Student Connect, by what you want to do." };

const Rows = ({ list }: { list: Feature[] }) => <ul className="rows">{list.map(f => <RowLink key={f.title} href={f.href} title={f.title} note={f.line} picture={<ThingSwatch thing={f.thing} />} />)}</ul>;

/** The whole app on one page. It lists only what this person can use. */
export default async function Explore({ searchParams }: PageProps<"/explore">) {
  const v = await getViewer(), { q: raw } = await searchParams, q = (typeof raw === "string" ? raw : "").trim().slice(0, 60), list = featuresFor(v, q), fresh = q ? [] : newFeatures(v, todayIST());
  return (
    <Page mark="cap" title="What you can do here">
      <Form action="/explore" role="search" className="mb-8"><SearchBox key={q} name="q" label="What do you want to do?" placeholder="Travel, papers, hostel" defaultValue={q} maxLength={60} autoComplete="off" /></Form>
      {!v && !q && <div className="mb-10 flex flex-wrap gap-2.5"><Link href="/try" className="btn">Explore with sample data</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}
      {q ? <>
        <p role="status" className="hint mb-3">{plural(list.length, "result")} for “{q}”</p>
        {list.length ? <Rows list={list} /> : <Empty action={<Link href="/explore" className="btn btn-line">Show everything</Link>}>Nothing here matches “{q}”. Try a shorter word.</Empty>}
      </> : <>
        {fresh.length > 0 && <Section title="New"><Rows list={fresh} /></Section>}
        {GROUPS.map(g => [g, list.filter(f => f.group === g)] as const).filter(([, l]) => l.length).map(([g, l]) => <Section key={g} title={g}><Rows list={l} /></Section>)}
      </>}
    </Page>
  );
}
