import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { ActionForm, Submit } from "@/components/form";
import { Empty, NoAccess } from "@/components/ui";
import { askedOf, type Question } from "@/lib/audition-kit";
import { answersOf, applicants, deskAudition, deskSlots, formOf, list, roundsOf, running } from "@/lib/auditions";
import { one } from "@/lib/db";
import { clock, longDate, nowIST, shortDate, utcToIST, whoLine } from "@/lib/format";
import { STAGES } from "@/lib/options";
import { canRunAuditions } from "@/lib/permissions";
import { desk } from "../../../load";
import { people as change, putInSlot } from "../../actions";
import { Marks } from "./marks";

export const metadata: Metadata = { title: "Applicant" };

export default async function ApplicantPage({ params }: PageProps<"/clubs/[slug]/manage/auditions/[id]/[person]">) {
  const { slug, v, db, club } = await desk(params), id = Number((await params).id), at = `/clubs/${slug}/manage/auditions/${id}`;
  if (!canRunAuditions(v, club.id)) return <NoAccess>Only the audition team of {club.name} can open this.</NoAccess>;
  if (!one(db, "select 1 from auditions where id = ? and club_id = ?", id, club.id)) notFound();
  const a = deskAudition(db, v, id), all = applicants(db, v, id), person = Number((await params).person), i = all.findIndex(p => p.id === person), p = all[i];
  if (!p) notFound();
  const own = p.user_id === v.user.id, live = running(p.stage), rounds = roundsOf(a), answers = answersOf(p);
  // The next one this person still has to mark, starting after the one on screen.
  const next = [...all.slice(i + 1), ...all.slice(0, i)].find(x => running(x.stage) && !x.mine && x.user_id !== v.user.id);
  const free = p.stage === "shortlisted" || p.stage === "audition" ? deskSlots(db, v, id).filter(s => s.round === p.round && s.starts_at > nowIST() && s.people.length < s.places && s.id !== p.slot_id) : [];
  return (
    <div className="gutter pt-3 pb-16 md:pt-8">
      <header className="mb-7 flex items-center gap-4"><Avatar id={p.user_id} name={p.name} size={72} />
        <div className="min-w-0"><h1 className="text-3xl/9">{p.name}</h1><p className="text-soft">{whoLine(p)}</p></div></header>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <dl className="rows">
            <Answer label="Applied for">{p.role}{p.role2 && <span className="block font-medium text-soft">Second choice: {p.role2}</span>}</Answer>
            {askedOf(formOf(a), p.role, p.role2).map(q => <Answer key={q.id} label={q.label}><Shown q={q} value={answers[q.id]} /></Answer>)}
          </dl>
          <p className="hint mt-3">Applied on {longDate(utcToIST(p.created_at))}. These answers are only for your audition team. Please don&apos;t share pictures of them.</p>
        </div>
        <div className="grid content-start gap-4">
          <section className="card p-5"><h2>Where they stand</h2>
            <p className="mt-2 font-semibold">{STAGES[p.stage]}{(p.stage === "shortlisted" || p.stage === "audition") && `: ${rounds[p.round - 1]?.name}`}</p>
            {p.slot && <p>{p.slot}{p.came !== null && (p.came ? ". Came" : ". Did not come")}</p>}
            {p.decision && <p className="mt-1"><span className="tag tag-marker">{STAGES[p.decision as "selected"]}</span> <span className="hint">not told yet</span></p>}
            {own && <p className="mt-2 text-soft">This is your own application. Someone else from the team decides on it.</p>}
            {live && !own && <>
              <ActionForm action={change} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="ids" value={p.id} />
                {rounds.map((r, n) => (p.stage === "applied" || p.round < n + 1) && <Submit key={n} name="do" value={`invite:${n + 1}`} className="btn-small" confirm={`Invite ${p.name} to ${r.name}? They are told now.`}>Invite: {r.name}</Submit>)}
                {([["selected", "Selected"], ["waitlisted", "Waiting list"], ["not_selected", "Not selected"]] as const).map(([d, word]) => <Submit key={d} name="do" value={p.decision === d ? "decide:" : `decide:${d}`} aria-pressed={p.decision === d} className={`btn-small ${p.decision === d ? "" : "btn-line"}`}>{word}</Submit>)}
              </ActionForm>
              {free.length > 0 && <ActionForm action={putInSlot} className="mt-4"><input type="hidden" name="id" value={p.id} />
                <label className="block"><span className="label">Give a time yourself</span><select name="slot" className="input">{free.map(s => <option key={s.id} value={s.id}>{shortDate(s.starts_at)}, {clock(s.starts_at)}, {s.venue}</option>)}</select></label><Submit className="btn-line btn-small mt-2.5">Give this time</Submit></ActionForm>}
            </>}
          </section>
          {!own && <section className="card p-5"><h2 className="mb-5">Your marks</h2><Marks key={p.id} id={p.id} criteria={list(a.criteria)} mine={p.mine} next={next && `${at}/${next.id}`} /></section>}
          {!own && p.mine && p.marks.length > 1 ? <section className="card p-5"><h2 className="mb-3">The team</h2><ul className="grid gap-4">{p.marks.filter(m => m.user_id !== v.user.id).map(m => (
            <li key={m.user_id}><b className="font-semibold">{m.name}</b><p className="text-soft">{m.aside ? "Stepped aside" : list(a.criteria).filter(c => m.scores[c]).map(c => `${c} ${m.scores[c]}`).join(", ")}</p>{m.note && <p className="mt-1 whitespace-pre-line">{m.note}</p>}</li>))}</ul></section>
            : !own && !p.mine && p.markers > 0 && <Empty>{p.markers} {p.markers === 1 ? "person has" : "people have"} marked this application. You see their marks after you give yours, so nobody copies the first opinion.</Empty>}
        </div>
      </div>
    </div>
  );
}

const Answer = ({ label, children }: { label: string; children: ReactNode }) => <div><dt className="hint">{label}</dt><dd className="mt-0.5 text-lg/7 font-medium wrap-anywhere whitespace-pre-line">{children}</dd></div>;
function Shown({ q, value }: { q: Question; value?: string | string[] }) {
  if (!value?.length) return <span className="text-soft">No answer</span>;
  if (Array.isArray(value)) return <>{value.join(", ")}</>;
  // eslint-disable-next-line @next/next/no-img-element -- a private photo, served only after a check
  if (q.type === "photo") return <a href={`/api/auditions/${value}`}><img src={`/api/auditions/${value}`} alt={`Photo from the applicant: ${q.label}`} className="mt-2 max-h-[32rem] rounded-inner" /></a>;
  if (q.type === "link") return <a href={value} rel="noopener noreferrer nofollow" target="_blank" className="link">{value}</a>;
  return <>{value}</>;
}
