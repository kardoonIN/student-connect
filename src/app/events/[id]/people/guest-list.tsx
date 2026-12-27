"use client";
import { startTransition, useOptimistic, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Sculpture, Thing } from "@/components/club";
import { Roll } from "@/components/moving";
import { palette, studio } from "@/lib/posters";
import { here } from "../../actions";

type Guest = { id: number; name: string; who: string; here: boolean };

/** The list at the door: find a name, tap Here. Every tap shows at once and is saved behind it. */
export function GuestList({ event, guests, open, note, look }: { event: number; guests: Guest[]; open: boolean; note: string; look: { palette: string; texture: string } | null }) {
  const [list, mark] = useOptimistic(guests, (was, now: Pick<Guest, "id" | "here">) => was.map(g => (g.id === now.id ? { ...g, here: now.here } : g)));
  const [name, setName] = useState(""), [error, setError] = useState("");
  const present = list.filter(g => g.here).length, shown = list.filter(g => g.name.toLowerCase().includes(name.trim().toLowerCase()));
  const tap = (g: Guest) => startTransition(async () => {
    mark({ id: g.id, here: !g.here });
    const r = await here(event, g.id, !g.here).catch(() => ({ error: "Check your connection and try again." }));
    startTransition(() => setError(r?.error ? `${g.name} was not saved. ${r.error}` : ""));
  });
  return (
    <>
      <div className="relative mb-4 overflow-hidden rounded-card p-6 [corner-shape:squircle]" style={look ? { ...studio(look.palette), color: palette(look.palette).fg } : { background: "var(--marker)", color: "var(--on-marker)" }}>
        <div aria-hidden className="absolute top-1/2 -right-8 w-44 -translate-y-1/2 md:right-6 md:w-52">{look ? <Sculpture club={look} eager sizes="14rem" /> : <Thing name="calendar" />}</div>
        <p role="status" className="relative flex gap-7 text-lg font-semibold">
          {([[list.length, "going"], [present, "here"]] as const).map(([n, word]) => <span key={word}><span className="display block text-6xl/none font-bold tabular-nums"><Roll n={n} /></span> {word}</span>)}
        </p>
        <span aria-hidden className="relative mt-5 block h-2 max-w-52 overflow-hidden rounded-full bg-current/25 md:max-w-80"><span className="block h-full rounded-full bg-current transition-[width] duration-600 ease-spring" style={{ width: `${(present / list.length) * 100}%` }} /></span>
      </div>
      {note && <p className="card mb-4 p-5 font-medium">{note}</p>}
      <input type="search" aria-label="Find a name" placeholder="Find a name" value={name} onChange={e => setName(e.target.value)} autoComplete="off" className="input mb-4 min-h-14 rounded-full px-6 text-lg" />
      <p role="alert" className="mb-3 font-semibold text-alert empty:hidden">{error}</p>
      {shown.length ? (
        <ul className="rows">{shown.map(g => (
          <li key={g.id} className="flex items-center gap-3">
            <Avatar id={g.id} name={g.name} />
            <span className="min-w-0 flex-1"><b className="block font-semibold wrap-anywhere">{g.name}</b><span className="hint block">{g.who}</span></span>
            {open ? (
              <button type="button" aria-pressed={g.here} aria-label={`${g.name} is here`} onClick={() => tap(g)} className="chip min-h-13 w-27 px-2 gap-1.5 bg-wash text-lg aria-pressed:bg-good aria-pressed:text-paper">
                {g.here && <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="[animation:turn-in_.5s_var(--ease-spring)]"><path d="m5 13 4.5 4.5L19 7.5" /></svg>}Here
              </button>
            ) : g.here && <span className="tag tag-good">Here</span>}
          </li>
        ))}</ul>
      ) : <p className="card p-6">Nobody on the list has that name. Ask them to open this event and press &ldquo;I&rsquo;m going&rdquo;.</p>}
    </>
  );
}
