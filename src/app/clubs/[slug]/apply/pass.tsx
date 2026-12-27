import Link from "next/link";
import type { CSSProperties } from "react";
import { Sculpture } from "@/components/club";
import { ActionForm, Submit } from "@/components/form";
import { roundsOf, running, type AuditionPage, type Mine, type OpenSlot } from "@/lib/auditions";
import { clock, longDate, shortDate, utcToIST } from "@/lib/format";
import { palette, studio } from "@/lib/posters";
import { book, withdraw } from "../actions";

/** What to say on top, and what happens next. */
function now(a: AuditionPage, m: Mine, times: boolean): [string, string] {
  const round = roundsOf(a)[m.round - 1]?.name ?? "the audition";
  switch (m.stage) {
    case "applied": return ["Application sent", `${a.club} is reading applications. You get an alert when something changes.`];
    case "shortlisted": return times ? ["Choose your time", `${a.club} invites you to: ${round}.`] : ["You are invited", `You are in for: ${round}. The club is still adding times. You get an alert when you can choose one.`];
    case "audition": return ["Your time is booked", round];
    case "waitlisted": return ["You are on the waiting list", "If a place opens up, you get an alert. You can keep applying to other clubs."];
    case "selected": return [`Welcome to ${a.club}`, "You are a member now. The members' chat is open for you."];
    case "not_selected": return ["Not this time", `${a.club} chose other people this time. Many members got in on their second or third try.`];
    default: return ["Application withdrawn", ""];
  }
}

/** An application after it was sent: a pass in the club's colours that always says what comes next. */
export function AuditionPass({ a, mine, slots, canChange }: { a: AuditionPage; mine: Mine; slots: OpenSlot[]; canChange: boolean }) {
  const free = slots.filter(s => s.left > 0 || s.id === mine.slot_id), [title, line] = now(a, mine, free.length > 0), p = palette(a.palette);
  const booked = slots.find(s => s.id === mine.slot_id), live = running(mine.stage), rounds = roundsOf(a);
  // Past steps are filled: sent, then each round, then the result.
  const steps = ["Sent", ...rounds.map(r => r.name), "Result"], at = mine.stage === "applied" ? 0 : mine.stage === "shortlisted" || mine.stage === "audition" ? mine.round : steps.length - 1;
  return (
    <div className="gutter pt-3 pb-16 md:pt-8"><div className="mx-auto max-w-2xl">
      <article className="relative isolate overflow-hidden rounded-card [corner-shape:squircle]" style={{ ...studio(a.palette), color: p.fg } as CSSProperties}>
        <Sculpture club={a} eager className="absolute -top-6 -right-12 -z-10 size-64 object-contain md:-right-4 md:size-80" sizes="20rem" />
        <div className="flex min-h-80 flex-col p-6 md:min-h-96 md:p-9">
          <p className="display max-w-[60%] text-2xl/7 font-bold tracking-tight">{a.club}</p>
          <p>{mine.role}</p>
          <div className="mt-auto pt-28">
            <h1 className="max-w-[14ch]">{title}</h1>
            {mine.stage === "audition" ? (
              <p className="mt-2 text-xl/7">{booked ? <><b>{longDate(booked.starts_at)}, {clock(booked.starts_at)}</b><br />{booked.venue}</> : <b>{mine.slot || "[Time to confirm]"}</b>}</p>
            ) : <p className="mt-2 max-w-[40ch] text-lg/6">{line}</p>}
          </div>
        </div>
        {/* The tear line of a ticket, cut out of the pass. */}
        <div aria-hidden className="relative mx-5 border-t-2 border-dashed border-current opacity-40" />
        <span aria-hidden className="absolute bottom-[4.6rem] -left-3 size-6 rounded-full bg-canvas" /><span aria-hidden className="absolute -right-3 bottom-[4.6rem] size-6 rounded-full bg-canvas" />
        <ol className="flex min-h-22 items-start gap-1.5 px-6 pt-6 pb-4 text-[.875rem]/4 md:px-9">{steps.map((s, i) => (
          <li key={i} aria-current={i === at ? "step" : undefined} className={`min-w-0 flex-1 ${i === at ? "font-bold" : ""}`}><span aria-hidden className="mb-1.5 block h-1.5 rounded-full bg-current" style={{ opacity: i <= at ? 1 : 0.28 }} /><span className="block leading-tight hyphens-auto">{s}</span></li>))}</ol>
      </article>

      {mine.note_to_applicant && <blockquote className="card mt-3 p-5"><p className="whitespace-pre-line">{mine.note_to_applicant}</p><footer className="hint mt-1">{a.club}</footer></blockquote>}
      {(mine.stage === "shortlisted" || mine.stage === "audition") && free.length > 0 && (
        mine.stage === "shortlisted" ? <Times slots={free} mine={mine} /> : free.length > 1 && <details className="card mt-3 p-5"><summary className="link min-h-11 list-none content-center">Change my time</summary><Times slots={free.filter(s => s.id !== mine.slot_id)} mine={mine} bare /></details>
      )}
      {live && a.prepare && mine.stage !== "waitlisted" && <section className="card mt-3 p-5 md:p-6"><h2>How to prepare</h2><p className="mt-2 whitespace-pre-line">{a.prepare}</p>
        {rounds[mine.round - 1]?.about && mine.stage !== "applied" && <p className="mt-3 text-soft">{rounds[mine.round - 1].name}: {rounds[mine.round - 1].about}</p>}</section>}

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {mine.stage === "audition" && booked && <a href={`/clubs/${a.slug}/apply/calendar?a=${a.id}`} className="btn">Add to calendar</a>}
        {canChange && <Link href={`/clubs/${a.slug}/apply?a=${a.id}&edit=1`} className="btn">Change my answers</Link>}
        {mine.stage === "selected" && <Link href={`/chat/${a.slug}-members`} className="btn">Open the members&apos; chat</Link>}
        {mine.stage === "not_selected" && <Link href="/clubs" className="btn">See other clubs</Link>}
        <Link href={`/chat/${a.slug}`} className="btn btn-line">Ask the club</Link>
        {live && <ActionForm action={withdraw} quiet><input type="hidden" name="id" value={mine.id} /><Submit className="btn-danger" confirm={`Withdraw from ${a.club}? Your answers are erased.`}>Withdraw</Submit></ActionForm>}
      </div>
      <p className="hint mt-6">Applied on {longDate(utcToIST(mine.created_at))}.{live && a.results_on && ` Results by ${longDate(a.results_on)}.`} If you feel something was unfair, <Link href="/help" className="link">tell the student council</Link>. They can&apos;t read your answers unless you share them.</p>
    </div></div>
  );
}

function Times({ slots, mine, bare }: { slots: OpenSlot[]; mine: Mine; bare?: boolean }) {
  const days = [...Map.groupBy(slots, s => s.starts_at.slice(0, 10))];
  return (
    <ActionForm action={book} className={bare ? "mt-4" : "card mt-3 p-5 md:p-6"}>
      <input type="hidden" name="id" value={mine.id} />
      {!bare && <h2 className="mb-4">Times you can choose</h2>}
      <div className="grid gap-5">{days.map(([day, list]) => (
        <fieldset key={day}><legend className="label">{shortDate(day)}, {[...new Set(list.map(s => s.venue))].join(" or ")}</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{list.map(s => (
            <label key={s.id} className="chip bg-wash px-2 tabular-nums"><input type="radio" name="slot" value={s.id} required className="sr-only" />{clock(s.starts_at)}{list.some(o => o !== s && o.starts_at === s.starts_at) && <span className="sr-only">, {s.venue}</span>}</label>))}</div>
        </fieldset>))}</div>
      <Submit className="mt-6 min-h-14 w-full text-lg sm:w-auto sm:px-10">Book this time</Submit>
    </ActionForm>
  );
}
