import { Flap } from "@/components/moving";
import type { MatchRow } from "@/lib/sports";

/** The board at the ground: dark in both themes, each letter of the score on its own flap. */
export function Board({ m, big }: { m: MatchRow; big?: boolean }) {
  return (
    <div className={`rounded-card bg-[#13151a] text-white [corner-shape:squircle] ${big ? "p-5 md:p-9" : "p-5"}`}>
      <div className="mb-4 flex items-center justify-between gap-3 text-[.9375rem] font-semibold">
        <span>{m.sport}{m.stage && `, ${m.stage}`}</span>
        <span className="flex items-center gap-2">{m.status === "live" && <span aria-hidden className="size-2.5 rounded-full bg-[#ff5a6e]" />}{{ live: "Live", planned: "Not started", done: "Finished", cancelled: "Cancelled" }[m.status]}</span>
      </div>
      <div className="grid gap-3">{(["a", "b"] as const).map(s => {
        const name = s === "a" ? m.side_a : m.side_b, score = (s === "a" ? m.score_a : m.score_b) || (m.status === "planned" ? "" : "0"), long = score.length > 6;
        return (
          <div key={s} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className={`display min-w-0 font-bold tracking-tight wrap-anywhere ${big ? "text-2xl/7 md:text-4xl" : "text-xl/6"} ${m.status === "done" && m.winner !== s && m.winner !== "draw" ? "text-white/70" : ""}`}>{name}{m.winner === s && <span className="mt-0.5 block text-[.9375rem]/5 font-semibold tracking-normal text-[#ffd34d]">Won</span>}</p>
            {score && <p className="ml-auto flex gap-[3px]"><span className="sr-only">{score}</span>{[...score].map((c, i) => (
              <Flap key={i} letter={c} wait={i * 70} className={`display rounded-[.4rem] bg-[#2a2e38] font-bold text-[#ffd34d] tabular-nums after:absolute after:inset-x-0 after:top-1/2 after:h-0.5 after:bg-[#13151a] ${long ? "h-9 min-w-5 px-0.5 text-lg" : big ? "h-16 min-w-10 px-1.5 text-[2.5rem] md:h-24 md:min-w-16 md:text-6xl" : "h-12 min-w-8 px-1 text-[1.75rem]"}`} />
            ))}</p>}
          </div>
        );
      })}</div>
      {m.winner === "draw" && <p className="mt-3 font-semibold text-[#ffd34d]">Draw</p>}
      {m.note && <p className="mt-3 text-white/85 wrap-anywhere">{m.note}</p>}
    </div>
  );
}
