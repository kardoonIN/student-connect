import Link from "next/link";
import { DayLeaf } from "@/components/event-list";
import { clock, longDate } from "@/lib/format";
import { isLate, type MatchRow } from "@/lib/sports";
import { Board } from "./board";

export const LiveList = ({ matches }: { matches: MatchRow[] }) => (
  <ul className="grid gap-3 md:grid-cols-2 md:gap-4">{matches.map(m => <li key={m.id}><Link href={`/sports/${m.id}`} aria-label={`${m.side_a} ${m.score_a} against ${m.side_b} ${m.score_b}, ${m.sport}, live`} className="block transition-[scale] duration-500 ease-spring active:scale-97"><Board m={m} /></Link></li>)}</ul>
);

export const ComingList = ({ matches }: { matches: MatchRow[] }) => (
  <ol className="rows">{matches.map(m => (
    <li key={m.id} className="relative flex items-center gap-3.5"><DayLeaf day={m.starts_at} />
      <div className="min-w-0 flex-1"><Link href={`/sports/${m.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{m.side_a} v {m.side_b}</Link>
        <p className="hint">{m.sport}{m.stage && `, ${m.stage}`}. {clock(m.starts_at)}, {m.venue}{isLate(m) && ". Not started yet"}</p></div></li>
  ))}</ol>
);

export const ResultList = ({ matches }: { matches: MatchRow[] }) => (
  <ul className="rows">{matches.map(m => (
    <li key={m.id} className="relative">
      <Link href={`/sports/${m.id}`} className="grid gap-1 after:absolute after:inset-0">{(["a", "b"] as const).map(s => (
        <span key={s} className={`flex justify-between gap-4 ${m.winner === s ? "font-bold" : ""}`}><span className="wrap-anywhere">{s === "a" ? m.side_a : m.side_b}{m.winner === s && <span className="sr-only">, won</span>}</span><span className="display shrink-0 tabular-nums">{s === "a" ? m.score_a : m.score_b}</span></span>
      ))}</Link>
      <p className="hint mt-1">{m.sport}{m.stage && `, ${m.stage}`}. {longDate(m.starts_at)}{m.winner === "draw" && ". Draw"}</p></li>
  ))}</ul>
);
