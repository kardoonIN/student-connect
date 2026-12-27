import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ClubSwatch, Thing, type ThingName } from "@/components/club";
import { Submit } from "@/components/form";
import { tone } from "@/components/hub";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { plural, yearName } from "@/lib/format";
import { PROGRAMMES } from "@/lib/options";
import { canSeePosts, headsWing, isAdmin, isCouncil, isHead, WINGS, type Wing } from "@/lib/permissions";
import { activeClubs, holders, hostelsFor, POSTS, type Holder } from "@/lib/roles";
import { endRole } from "../actions";
import { Do, Queue } from "../queue";

export const metadata: Metadata = { title: "Posts and people" };

const THINGS: Record<Wing, ThingName> = { cultural: "fest", sports: "trophy", technical: "cap" };
const hrefOf = (key: string) => `/council/roles/${encodeURIComponent(key)}`;
const names = (list: Holder[] = []) => list.map(h => h.name).join(", ");
const Nobody = () => <span className="text-soft">Nobody yet</span>;

export default async function Posts({ searchParams }: PageProps<"/council/roles">) {
  const v = await getViewer(), db = getDb(), { show } = await searchParams;
  if (!canSeePosts(v)) return <NoAccess>This page is for the student council and mess secretaries.</NoAccess>;
  const by = Map.groupBy(holders(db, v!), h => h.key), hostels = hostelsFor(db, v!);
  const tabs = [...(isCouncil(v) ? [["council", "Council"], ["clubs", "Clubs"], ["classes", "Classes"]] : []), ...(hostels.length || isHead(v) ? [["hostels", "Hostels"]] : [])];
  const tab = tabs.find(([key]) => key === show)?.[0] ?? tabs[0][0];
  return (
    <Page wide title="Posts and people" intro="Tap a post to see what it lets a person do, or to change who holds it.">
      {tabs.length > 1 && <nav aria-label="Kinds of post" className="scroller mb-7 snap-none gap-2">{tabs.map(([key, name]) => <Link key={key} href={`/council/roles?show=${key}`} scroll={false} aria-current={key === tab ? "page" : undefined} className="chip">{name}</Link>)}</nav>}
      {tab === "council" && <Council by={by} admin={isAdmin(v)} />}
      {tab === "clubs" && Object.entries({ ...WINGS, service: "College offices" }).sort(([a], [b]) => +headsWing(v, b) - +headsWing(v, a)).map(([wing, name]) => {
        const clubs = activeClubs(db).filter(c => c.wing === wing), empty = clubs.filter(c => !by.has(`coordinator:${c.id}`)).length;
        return clubs.length > 0 && (
          <Section key={wing} title={name} more={empty > 0 && <span className="hint">{plural(empty, "club has", "clubs have")} no coordinator</span>}>
            <ul className="grid gap-2.5 md:grid-cols-2">{clubs.map(c => (
              <li key={c.id} className="card relative flex items-center gap-3.5 p-3.5">
                <ClubSwatch club={c} size={52} />
                <div className="min-w-0"><h3><Link href={hrefOf(`coordinator:${c.id}`)} className="after:absolute after:inset-0">{c.name}</Link></h3><p>{names(by.get(`coordinator:${c.id}`)) || <Nobody />}</p></div>
              </li>
            ))}</ul>
          </Section>
        );
      })}
      {tab === "classes" && [...Map.groupBy(PROGRAMMES, p => p.group)].map(([group, list]) => (
        <Section key={group} title={group}>
          <ul className="grid gap-2.5 md:grid-cols-2">{list.map(p => (
            <li key={p.id} className="card p-5">
              <h3>{p.name}</h3>
              <ul className="mt-2 grid grid-cols-2 gap-2">{Array.from({ length: p.years }, (_, i) => `class_rep:${p.short}:${i + 1}`).map((key, i) => (
                <li key={key} className="contents"><Link href={hrefOf(key)} className="min-h-11 rounded-inner bg-wash px-3.5 py-2.5 text-[.9375rem]/5"><span className="block font-semibold">{yearName(i + 1)}</span>{names(by.get(key)) || <Nobody />}</Link></li>
              ))}</ul>
            </li>
          ))}</ul>
        </Section>
      ))}
      {tab === "hostels" && (hostels.length ? <ul className="grid gap-2.5 md:grid-cols-2">{hostels.map(h => (
        <li key={h.id} className="card p-5">
          <h2 className="text-lg/6">{h.name}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-2">{(["mess_secretary", "mess_member"] as const).map(role => (
            <li key={role} className="contents"><Link href={hrefOf(`${role}:${h.id}`)} className="min-h-11 rounded-inner bg-wash px-3.5 py-2.5 text-[.9375rem]/5"><span className="block font-semibold">{POSTS[role].title}</span>{names(by.get(`${role}:${h.id}`)) || <Nobody />}</Link></li>
          ))}</ul>
        </li>
      ))}</ul> : <Empty>There are no hostels here yet.</Empty>)}
    </Page>
  );
}

/** Each wing is a table with seats. An empty seat stays visible as a dashed ring. */
function Council({ by, admin }: { by: Map<string, Holder[]>; admin: boolean }) {
  const old = [...by].filter(([key]) => key.endsWith("_secretary:all")).flatMap(([, list]) => list);
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3 md:gap-4">{(Object.keys(WINGS) as Wing[]).map(wing => (
        <section key={wing} className="tile p-5 md:p-6" style={tone(THINGS[wing])}>
          <Thing name={THINGS[wing]} className="absolute -top-2 -right-2 size-28" />
          <h2 className="relative min-h-14 max-w-[11ch]">{WINGS[wing]}</h2>
          {(["general_secretary", "joint_secretary"] as const).map(role => {
            const key = `${role}:${wing}`, list = by.get(key) ?? [], size = role === "general_secretary" ? 72 : 52;
            return (
              <Link key={key} href={hrefOf(key)} className="relative mt-4 flex items-center gap-3.5 rounded-inner bg-ink/12 p-3.5">
                <span className="flex w-18 shrink-0 justify-center -space-x-4">{list.length ? list.slice(0, 2).map(h => <Avatar key={h.id} id={h.user_id} name={h.name} size={size} />) : <span aria-hidden className="rounded-full border-2 border-dashed border-field" style={{ width: size, height: size }} />}</span>
                <span className="min-w-0"><span className="block text-lg/6 font-semibold">{names(list) || "Nobody yet"}</span><span className="block text-[.9375rem]/5">{POSTS[role].title}</span></span>
              </Link>
            );
          })}
        </section>
      ))}</div>
      {old.length > 0 && (
        <Section title="Posts for every wing" className="mt-10">
          <p className="mb-4 max-w-prose">These older posts cover all three wings. Give each person a post in one wing, then end the old one.</p>
          <Queue><ul className="rows">{old.map(h => (
            <li key={h.id} className="flex items-center gap-3.5">
              <Avatar id={h.user_id} name={h.name} /><div className="min-w-0 flex-1"><h3>{h.name}</h3><p>{h.title}</p></div>
              {admin && <Do action={endRole} id={h.id}><Submit className="btn-small btn-danger" confirm={`End this post for ${h.name}? They lose its access at once.`}>End<span className="sr-only"> the post of {h.name}</span></Submit></Do>}
            </li>
          ))}</ul></Queue>
        </Section>
      )}
    </>
  );
}
