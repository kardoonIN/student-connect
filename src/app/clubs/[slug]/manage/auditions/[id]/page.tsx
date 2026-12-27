import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Thing } from "@/components/club";
import { ActionForm, Choice, Field, Submit } from "@/components/form";
import { Empty, NoAccess, Page } from "@/components/ui";
import { applicants, deskAudition, deskSlots, isOpen, list, roundsOf, running, type Applicant, type DeskSlot } from "@/lib/auditions";
import type { Round } from "@/lib/audition-kit";
import { one } from "@/lib/db";
import { clock, longDate, nowIST, plural, shortDate, todayIST, whoLine } from "@/lib/format";
import { STAGES } from "@/lib/options";
import { canRunAuditions } from "@/lib/permissions";
import { desk } from "../../load";
import { came, dropSlot, results, setOpen, slots as makeSlots } from "../actions";
import { PickPeople } from "../pick";

export const metadata: Metadata = { title: "Audition desk" };
const VIEWS = [["people", "People"], ["times", "Times"], ["results", "Results"]] as const;

export default async function AuditionDesk({ params, searchParams }: PageProps<"/clubs/[slug]/manage/auditions/[id]">) {
  const { slug, v, db, club } = await desk(params), id = Number((await params).id), search = await searchParams, at = `/clubs/${slug}/manage/auditions/${id}`;
  if (!canRunAuditions(v, club.id)) return <NoAccess>Only the audition team of {club.name} can open this.</NoAccess>;
  if (!one(db, "select 1 from auditions where id = ? and club_id = ?", id, club.id)) notFound();
  const a = deskAudition(db, v, id);
  if (a.draft) redirect(`${at}/edit`);
  const view = VIEWS.find(([k]) => k === search.view)?.[0] ?? "people", people = applicants(db, v, id), rounds = roundsOf(a), open = isOpen(a);
  return (
    <Page mark={club} title={a.title} intro={open ? `Open till ${longDate(a.closes_on)}. ${plural(people.length, "person has", "people have")} applied.` : `Applications are closed. ${plural(people.length, "person", "people")} applied.`}
      action={<div className="flex flex-wrap gap-2.5"><Link href={`${at}/edit`} className="btn btn-line">Edit</Link>
        {(open || a.closes_on >= todayIST()) && <ActionForm action={setOpen} quiet><input type="hidden" name="id" value={id} /><input type="hidden" name="club" value={slug} /><Submit name="open" value={open ? "0" : "1"} className="btn-line" confirm={open ? "Stop taking applications? You can open them again." : undefined}>{open ? "Close" : "Open again"}</Submit></ActionForm>}</div>}>
      <nav aria-label="Audition" className="mb-7 grid grid-cols-3 gap-1 rounded-full bg-wash p-1">{VIEWS.map(([k, name]) => (
        <Link key={k} href={`${at}?view=${k}`} scroll={false} aria-current={k === view ? "page" : undefined} className="grid min-h-11 place-items-center rounded-full font-semibold transition-colors duration-200 aria-[current]:bg-marker aria-[current]:text-on-marker">{name}</Link>))}</nav>
      {view === "people" ? <People people={people} rounds={rounds} roles={list(a.roles)} at={at} show={String(search.show ?? "")} role={String(search.role ?? "")} me={v.user.id} />
        : view === "times" ? <Times slots={deskSlots(db, v, id)} rounds={rounds} audition={id} waiting={people.filter(p => p.stage === "shortlisted").length} at={at} />
          : <Results people={people} audition={id} places={a.places} at={at} />}
    </Page>
  );
}

/** What to say about where a person stands. */
const where = (p: Applicant, rounds: Round[]) => p.stage === "shortlisted" ? `Invited to ${rounds[p.round - 1]?.name ?? "a round"}` : p.stage === "audition" ? `Time booked, ${rounds[p.round - 1]?.name ?? "audition"}` : STAGES[p.stage];

function People({ people, rounds, roles, at, show, role, me }: { people: Applicant[]; rounds: Round[]; roles: string[]; at: string; show: string; role: string; me: number }) {
  // Only the filters that would show somebody.
  const groups = [["", "Everyone", () => true], ["new", "New", p => p.stage === "applied"], ...rounds.map((r, i) => [`r${i + 1}`, r.name, (p: Applicant) => (p.stage === "shortlisted" || p.stage === "audition") && p.round === i + 1] as Group), ["unmarked", "Not marked by you", p => running(p.stage) && !p.mine && p.user_id !== me], ["done", "Finished", p => !running(p.stage)]] as Group[];
  const used = groups.filter(([k, , test]) => !k || people.some(test)), [key, , test] = used.find(([k]) => k === show) ?? used[0];
  const shown = people.filter(p => test(p) && (!role || p.role === role || p.role2 === role)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const link = (s: string, r: string) => `${at}?${new URLSearchParams({ view: "people", ...(s && { show: s }), ...(r && { role: r }) })}`;
  if (!people.length) return <Empty picture={<Thing name="people" />}>Nobody has applied yet. Share the club page in your chats, and post an update about the audition.</Empty>;
  return (
    <>
      <div className="scroller mb-3 gap-2">{used.map(([k, name, t]) => <Link key={k} href={link(k, role)} scroll={false} aria-current={k === key ? "true" : undefined} className="chip">{name}<span className="ml-1.5 opacity-60">{people.filter(t).length}</span></Link>)}</div>
      {roles.length > 1 && <div className="scroller mb-5 gap-2">{["", ...roles.filter(r => people.some(p => p.role === r || p.role2 === r))].map(r => <Link key={r} href={link(key, r)} scroll={false} aria-current={r === role ? "true" : undefined} className="chip min-h-10 bg-wash px-4 text-[.9375rem]">{r || "All roles"}</Link>)}</div>}
      {!shown.length ? <Empty>Nobody here fits both choices.</Empty> : (
        <PickPeople rounds={rounds.map((r, i) => ({ n: i + 1, name: r.name }))}>
          <ul className="rows">{shown.map(p => (
            <li key={p.id} className="relative flex items-center gap-3">
              {running(p.stage) && p.user_id !== me ? <label className="relative z-10 -my-2 -ml-2 grid size-11 shrink-0 place-items-center"><input type="checkbox" name="ids" value={p.id} className="size-5.5" /><span className="sr-only">Choose {p.name}</span></label> : <span className="w-9 shrink-0" />}
              <Avatar id={p.user_id} name={p.name} />
              <div className="min-w-0 flex-1"><Link href={`${at}/${p.id}`} className="block font-semibold wrap-anywhere after:absolute after:inset-0">{p.name}</Link>
                <p className="hint">{p.role}{p.role2 && `, then ${p.role2}`}</p><p className="hint">{whoLine(p)}. {where(p, rounds)}</p></div>
              <Score p={p} me={me} />
            </li>))}</ul>
        </PickPeople>
      )}
    </>
  );
}
type Group = [key: string, name: string, test: (p: Applicant) => boolean];

const Score = ({ p, me }: { p: Applicant; me: number }) => p.user_id === me ? <span className="tag">You</span> : p.score !== null
  ? <span className="shrink-0 text-right"><b className="display block text-xl/6 font-bold tabular-nums">{p.score.toFixed(1)}</b><span className="hint">of 5</span></span>
  : p.mine?.aside ? <span className="hint">Stepped aside</span> : running(p.stage) ? <span className="tag tag-hot">Mark</span> : null;

function Times({ slots, rounds, audition, waiting, at }: { slots: DeskSlot[]; rounds: Round[]; audition: number; waiting: number; at: string }) {
  const now = nowIST(), today = now.slice(0, 10), next = Math.max(1, ...slots.map(s => s.round)), days = [...Map.groupBy(slots, s => `${s.starts_at.slice(0, 10)} ${s.round}`)];
  return (
    <>
      {waiting > 0 && <p className="card mb-4 p-4.5"><b>{plural(waiting, "invited person has", "invited people have")} no time yet.</b> They choose one themselves as soon as there are free times.</p>}
      {days.map(([key, list]) => (
        <section key={key} className="mb-6"><h2>{key.startsWith(today) ? "Today" : shortDate(list[0].starts_at)}</h2><p className="mb-3 text-soft">{rounds[list[0].round - 1]?.name}, {[...new Set(list.map(s => s.venue))].join(" and ")}</p>
          <ul className="rows">{list.map(s => (
            <li key={s.id} className="flex items-start gap-4"><b className="w-19 shrink-0 pt-2 tabular-nums">{clock(s.starts_at)}</b>
              <div className="min-w-0 flex-1">{s.people.length ? <ul className="grid gap-2">{s.people.map(p => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3"><span className="min-w-0"><Link href={`${at}/${p.id}`} className="link inline-flex min-h-11 items-center">{p.name}</Link> <span className="hint">{p.role}</span></span>
                  {s.starts_at.slice(0, 10) <= today && <ActionForm action={came} quiet className="flex gap-1.5"><input type="hidden" name="id" value={p.id} />
                    <Submit name="came" value="1" aria-pressed={p.came === 1} className="chip min-h-11 border-0 bg-wash px-4 text-ink">Came<span className="sr-only">: {p.name}</span></Submit><Submit name="came" value="0" aria-pressed={p.came === 0} className="chip min-h-11 bg-wash px-4 text-ink">Did not<span className="sr-only">: {p.name}</span></Submit></ActionForm>}
                </li>))}</ul> : <p className="pt-2 text-soft">Free</p>}
                {s.people.length > 0 && s.people.length < s.places && <p className="hint">{s.places - s.people.length} more can come</p>}</div>
              {s.starts_at > now && <ActionForm action={dropSlot} quiet><input type="hidden" name="id" value={s.id} /><Submit className="btn-line btn-small" aria-label={`Remove ${clock(s.starts_at)}`} confirm={s.people.length ? `Remove this time? ${s.people.map(p => p.name).join(", ")} will be told and can choose again.` : undefined}>Remove</Submit></ActionForm>}
            </li>))}</ul>
        </section>))}
      <section className="card p-5 md:p-7"><h2>Add times</h2><p className="mt-1 mb-5 text-soft">Say when and where. We cut it into turns, and invited people pick one.</p>
        <ActionForm action={makeSlots} className="grid gap-5">
          <input type="hidden" name="audition" value={audition} />
          {rounds.length > 1 ? <Choice label="Round" name="round" defaultValue={next}>{rounds.map((r, i) => <option key={i} value={i + 1}>{r.name}</option>)}</Choice> : <input type="hidden" name="round" value="1" />}
          <Field label="Place" name="venue" required maxLength={100} placeholder="For example: Seminar hall, Block C" defaultValue={slots.at(-1)?.venue} />
          <div className="fields"><Field label="Day" name="day" type="date" min={today} required />
          <Field label="From" name="from" type="time" defaultValue="17:00" required /><Field label="Until" name="until" type="time" defaultValue="19:00" required />
          <Field stepper={5} label="Minutes each" name="minutes" type="number" inputMode="numeric" min={3} max={240} defaultValue={10} required /><Field stepper={5} label="Break" name="gap" type="number" inputMode="numeric" min={0} max={60} defaultValue={5} /><Field stepper={1} label="People" name="places" type="number" inputMode="numeric" min={1} max={100} defaultValue={1} required /></div>
          <p className="hint">Leave a few minutes between turns to write marks. For a group round, let more people come at one time.</p>
          <div><Submit className="w-full sm:w-auto">Add these times</Submit></div>
        </ActionForm>
      </section>
    </>
  );
}

function Results({ people, audition, places, at }: { people: Applicant[]; audition: number; places: number | null; at: string }) {
  const ready = people.filter(p => p.decision && p.decision !== p.stage), open = people.filter(p => running(p.stage) && !p.decision), told = people.filter(p => !running(p.stage));
  const picked = people.filter(p => p.stage === "selected" || p.decision === "selected").length;
  const group = (d: string) => ready.filter(p => p.decision === d);
  return (
    <>
      <div className="card p-6"><p className="display text-4xl/10 font-bold tracking-tight tabular-nums">{picked}{places ? <span className="text-soft"> of {places}</span> : null}</p><p className="mt-1 text-soft">selected so far{places && picked > places ? `, ${picked - places} more than your places` : ""}</p></div>
      {ready.length > 0 ? (
        <section className="mt-8"><h2>Ready to send</h2><p className="mt-1 mb-4 text-soft">Only your team can see this. Everyone below is told at the same moment.</p>
          <div className="rows">{(["selected", "waitlisted", "not_selected"] as const).filter(d => group(d).length).map(d => <div key={d}><h3>{STAGES[d]}</h3><p className="mt-1">{group(d).map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link href={`${at}/${p.id}`} className="link">{p.name}</Link></span>)}</p></div>)}</div>
          <ActionForm action={results} className="mt-5"><input type="hidden" name="id" value={audition} /><Submit className="min-h-14 w-full text-lg sm:w-auto sm:px-12" confirm={`Send ${plural(ready.length, "result")} now? Selected people become members. This can't be undone.`}>Send {plural(ready.length, "result")}</Submit></ActionForm>
        </section>
      ) : <div className="mt-4"><Empty>No results are waiting. Tick people in the People list and choose Decide.</Empty></div>}
      {open.length > 0 && <p className="mt-6 text-soft">{plural(open.length, "person still waits", "people still wait")} for a decision.</p>}
      {told.length > 0 && <section className="mt-10"><h2 className="mb-3.5">Already told</h2><ul className="rows">{told.map(p => <li key={p.id} className="flex items-center justify-between gap-3"><Link href={`${at}/${p.id}`} className="link">{p.name}</Link><span className={`tag ${p.stage === "selected" ? "tag-good" : ""}`}>{STAGES[p.stage]}</span></li>)}</ul></section>}
    </>
  );
}
