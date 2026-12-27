import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Share } from "@/app/events/share";
import { Summary } from "@/components/fold";
import { ActionForm, Field, Submit } from "@/components/form";
import { Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { festNames } from "@/lib/fests";
import { clock, longDate } from "@/lib/format";
import { canRunMatches } from "@/lib/permissions";
import { isLate, matchById, stepsOf, type MatchRow } from "@/lib/sports";
import { move, tap, type } from "../actions";
import { Board } from "../board";
import { LiveRefresh } from "../live";
import { MatchForm } from "../match-form";

export async function generateMetadata({ params }: PageProps<"/sports/[id]">): Promise<Metadata> {
  const m = matchById(getDb(), Number((await params).id));
  return { title: m ? `${m.side_a} v ${m.side_b}` : "Match" };
}

export default async function MatchPage({ params }: PageProps<"/sports/[id]">) {
  const db = getDb(), v = await getViewer(), m = matchById(db, Number((await params).id));
  if (!m) notFound();
  const runs = canRunMatches(v);
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto max-w-3xl">
      {m.status === "live" && <LiveRefresh />}
      <h1 className="mb-4 wrap-anywhere md:mb-6">{m.title || `${m.side_a} v ${m.side_b}`}</h1>
      <div aria-live="polite"><Board m={m} big /></div>
      {runs && <Scorer m={m} />}
      <dl className="my-8 grid grid-cols-2 gap-5 [&_dd]:text-lg/6 [&_dd]:font-semibold [&_dt]:text-soft">
        <div><dt>When</dt><dd>{longDate(m.starts_at)}, {clock(m.starts_at)}</dd>{isLate(m) && <dd className="text-base! text-soft">Not started yet</dd>}</div>
        <div><dt>Ground</dt><dd className="wrap-anywhere">{m.venue}</dd></div>
        {m.fest_slug && <div className="col-span-2"><dt>Part of</dt><dd><Link href={`/fests/${m.fest_slug}`} className="link">{m.fest}</Link></dd></div>}
      </dl>
      <Share title={`${m.side_a} v ${m.side_b}, ${m.sport}`} />
      {runs && <div className="mt-10"><Section title="Match details">
        <details className="card p-5"><Summary>Change the details</Summary><div className="mt-5"><MatchForm m={m} fests={festNames(db)} /></div></details>
        {m.status === "planned" && <Move m={m} to="cancelled" className="btn-danger mt-3" confirm="Cancel this match?">Cancel match</Move>}
        {m.status === "live" && <Move m={m} to="planned" className="btn-line mt-3" confirm="Put it back in the list of coming matches?">Not started after all</Move>}
      </Section></div>}
    </div></div>
  );
}

const Move = ({ m, to, children, className = "", confirm }: { m: MatchRow; to: MatchRow["status"]; children: string; className?: string; confirm?: string }) =>
  <ActionForm action={move}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="to" value={to} /><Submit className={className} confirm={confirm}>{children}</Submit></ActionForm>;

/** For the sports council at the ground: large buttons, one hand, one column for each side. */
function Scorer({ m }: { m: MatchRow }) {
  if (m.status === "planned") return <div className="mt-4"><Move m={m} to="live" className="min-h-16 w-full text-xl">Start the match</Move></div>;
  if (m.status === "cancelled") return <div className="mt-4"><Move m={m} to="planned" className="btn-line w-full">Put the match back</Move></div>;
  const live = m.status === "live";
  return (
    <div className="mt-4 grid gap-4">
      {live && <div className="grid grid-cols-2 gap-3">{(["a", "b"] as const).map(s => {
        const name = s === "a" ? m.side_a : m.side_b;
        return (
          <ActionForm key={s} action={tap} quiet className="card p-3">
            <input type="hidden" name="id" value={m.id} /><input type="hidden" name="side" value={s} />
            <h2 className="mb-2.5 truncate text-center text-lg!">{name}</h2>
            <div className="grid grid-cols-2 gap-2">
              {stepsOf(m.sport).map((n, _, all) => <Submit key={n} name="by" value={n} aria-label={`Add ${n} to ${name}`} className={`display min-h-18 rounded-[1.25rem] px-0 text-3xl font-bold ${all.length === 1 || (all.length === 3 && n === 1) ? "col-span-2" : ""}`}>+{n}</Submit>)}
              {m.sport === "Cricket" && <Submit name="by" value="wicket" aria-label={`Wicket, ${name}`} className="btn-danger col-span-2 min-h-14 rounded-[1.25rem] px-0">Wicket</Submit>}
              <Submit name="by" value="-1" aria-label={`Take 1 from ${name}`} className="btn-line col-span-2 rounded-[1.25rem] px-0">−1</Submit>
            </div>
          </ActionForm>
        );
      })}</div>}
      <details className="card p-5"><Summary>{live ? "Type the score or a note" : "Correct the score"}</Summary>
        <ActionForm action={type} reset className="mt-4 grid gap-4"><input type="hidden" name="id" value={m.id} />
          <div className="grid grid-cols-2 gap-3"><Field label={m.side_a} name="score_a" maxLength={14} defaultValue={m.score_a} /><Field label={m.side_b} name="score_b" maxLength={14} defaultValue={m.score_b} /></div>
          <Field label="Note (optional)" name="note" maxLength={120} defaultValue={m.note} placeholder="12.4 overs, half time, second set" />
          <Submit className="sm:justify-self-start">Save score</Submit></ActionForm></details>
      {live ? <details className="card p-5"><Summary>Finish the match</Summary>
        <ActionForm action={move} className="mt-4 grid gap-4"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="to" value="done" />
          <fieldset><legend className="label">Who won?</legend><div className="flex flex-wrap gap-2">{[["a", m.side_a], ["b", m.side_b], ["draw", "Draw"]].map(([k, text]) => <label key={k} className="chip bg-wash"><input type="radio" name="winner" value={k} required className="sr-only" />{text}</label>)}</div></fieldset>
          <Submit className="sm:justify-self-start">Save the result</Submit></ActionForm></details>
        : <Move m={m} to="live" className="btn-line" confirm="Open this match again? The winner is cleared.">Match is not over</Move>}
    </div>
  );
}
