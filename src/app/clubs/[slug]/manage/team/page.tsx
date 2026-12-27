import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { ActionForm, Field, SearchBox, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { members, peopleToAdd, type Member } from "@/lib/clubs";
import { whoLine } from "@/lib/format";
import { canManageMembers, isCoordinator, POWERS } from "@/lib/permissions";
import { add, end, powers, title } from "../actions";
import { desk } from "../load";

export const metadata: Metadata = { title: "Club team" };
const TITLES = ["Co-coordinator", "Event lead", "Design lead", "Social media lead", "Treasurer", "Mentor"];

export default async function Team({ params, searchParams }: PageProps<"/clubs/[slug]/manage/team">) {
  const { v, db, club } = await desk(params), q = String((await searchParams).q ?? "").trim();
  if (!canManageMembers(v, club.id)) return <NoAccess>Only people who look after members of {club.name} can open this.</NoAccess>;
  const team = members(db, club.id), lead = isCoordinator(v, club.id), found = q ? peopleToAdd(db, v, club.id, q) : [];
  const group = (role: Member["role"]) => team.filter(m => m.role === role), row = (m: Member) => <Person key={m.id} m={m} me={v.user.id} lead={lead} />;
  return (
    <Page mark={club} title="Team" intro={club.name}>
      <Section title="Coordinators">
        {group("coordinator").length ? <ul className="rows">{group("coordinator").map(row)}</ul> : <Empty>No coordinator yet. The General Secretary chooses one.</Empty>}
        <p className="hint mt-3">Coordinators can do everything for the club. The General Secretary chooses them and hands over to the next ones.</p>
      </Section>
      <Section title="Core team">
        {group("core").length ? <ul className="rows">{group("core").map(row)}</ul> : <Empty>{lead ? "Share the work. Open a member below and choose what they may do." : "Nobody is in the core team yet."}</Empty>}
      </Section>
      <Section title="Members">
        {group("member").length ? <ul className="rows">{group("member").map(row)}</ul> : <Empty>People you select in an audition become members by themselves.</Empty>}
      </Section>
      <Section title="Add someone who is already in the club">
        <form><SearchBox label="Search by name" name="q" defaultValue={q} placeholder="Name" minLength={2} /></form>
        {q && (found.length ? <ul className="rows mt-3">{found.map(p => (
          <li key={p.id} className="flex items-center gap-3"><Avatar id={p.id} name={p.name} /><span className="min-w-0 flex-1"><b className="block font-semibold wrap-anywhere">{p.name}</b><span className="hint block truncate">{whoLine(p)}</span></span>
            <ActionForm action={add} quiet><input type="hidden" name="club" value={club.id} /><input type="hidden" name="person" value={p.id} /><Submit className="btn-small">Add<span className="sr-only"> {p.name}</span></Submit></ActionForm></li>))}</ul>
          : <p className="mt-4 text-soft">No one found. They need a confirmed account, and to follow {club.name} or be listed in People.</p>)}
      </Section>
    </Page>
  );
}

function Person({ m, me, lead }: { m: Member; me: number; lead: boolean }) {
  const can = JSON.parse(m.can) as string[], self = m.user_id === me, canPower = lead && !self && m.role !== "coordinator", canTitle = m.role !== "coordinator" || lead, canEnd = !self && (m.role === "member" || (m.role === "core" && lead));
  return (
    <li><details className="group">
      <summary className="flex min-h-11 list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><Avatar id={m.user_id} name={m.name} />
        <span className="min-w-0 flex-1"><b className="block font-semibold wrap-anywhere">{m.name}{self && " (you)"}</b><span className="hint block">{m.title ?? "Member"}. {whoLine(m)}</span>
          {m.role === "core" && <span className="hint block">Can: {can.map(p => POWERS[p as keyof typeof POWERS].toLowerCase()).join("; ")}</span>}</span>
        {(canPower || canTitle || canEnd) && <span className="tag min-h-9 shrink-0 px-3.5"><span className="group-open:hidden">Change</span><span className="hidden group-open:inline">Close</span></span>}</summary>
      <div className="grid gap-7 pt-5 pb-2">
        {canPower && <ActionForm action={powers}><input type="hidden" name="id" value={m.id} />
          <fieldset><legend className="label">What {m.name} may do for the club</legend><div className="grid">{Object.entries(POWERS).map(([p, text]) => (
            <label key={p} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="can" value={p} defaultChecked={can.includes(p)} className="size-5 shrink-0" />{text}</label>))}</div></fieldset>
          <Submit className="btn-small mt-3">Save</Submit><p className="hint mt-2">With at least one tick they are in the core team. Without any, they are a member.</p></ActionForm>}
        {canTitle && <ActionForm action={title}><input type="hidden" name="id" value={m.id} /><Field label="Title" name="title" defaultValue={m.title ?? "Member"} required maxLength={40} ideas={TITLES} /><Submit className="btn-line btn-small mt-3">Save title</Submit></ActionForm>}
        {canEnd && <ActionForm action={end}><input type="hidden" name="id" value={m.id} /><Submit className="btn-danger btn-small" confirm={`End ${m.name}'s membership? They lose the members' chat.`}>End membership</Submit></ActionForm>}
      </div>
    </details></li>
  );
}
