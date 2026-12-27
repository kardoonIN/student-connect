"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { ActionForm, Submit } from "@/components/form";
import { tone } from "@/components/hub";
import type { Sharer } from "@/lib/circle";
import { end } from "./actions";
import { Face } from "./face";

type Who = { id: number; name: string };
const MOST = 9; // More people than this would touch each other on a small phone. The list below shows everyone.

/** The person in the middle, their closest people around them. A coloured ring means there is something to see. */
export function Orbit({ me, circle, sharers, seenBy }: { me: Who; circle: Who[]; sharers: Sharer[]; seenBy: Record<string, string> }) {
  const [at, setAt] = useState<{ id: number; i: number } | null>(null);
  const live = new Set(sharers.map(s => s.id)), shown = [...circle].sort((a, b) => Number(live.has(b.id)) - Number(live.has(a.id))).slice(0, MOST);
  const others = sharers.filter(s => s.id !== me.id && !circle.some(c => c.id === s.id)), open = (id: number) => setAt({ id, i: 0 });
  // Up to 4 people share one ring. With more, 3 sit inside and up to 6 outside, in the gaps between them.
  const two = shown.length > 4, spot = (i: number) => {
    const out = two && i > 2, angle = (out ? [30, 210, 90, 270, 150, 330][i - 3] : (i * 360) / (two ? 3 : shown.length)) * Math.PI / 180 - Math.PI / 2, r = out ? 37 : two ? 24 : 34;
    return { left: `${50 + r * Math.cos(angle)}%`, top: `${50 + r * Math.sin(angle)}%` };
  };
  return <>
    <div className="tile mx-auto mb-8 aspect-square w-full max-w-lg" style={tone("circle")}>
      <span aria-hidden className={`absolute rounded-full border-2 border-dashed border-ink/15 ${two ? "inset-[13%]" : "inset-[16%]"}`} />{two && <span aria-hidden className="absolute inset-[26%] rounded-full border-2 border-ink/10" />}
      <div className="absolute top-1/2 left-1/2 -translate-1/2"><Person p={me} label="You" live={live.has(me.id)} size={two ? 56 : 88} href="/me" open={() => open(me.id)} /></div>
      <ul>{shown.map((p, i) => (
        <li key={p.id} className="absolute -translate-1/2 [animation:rise_.6s_var(--ease-spring)_backwards]" style={{ ...spot(i), animationDelay: `${i * 50}ms` }}>
          <Person p={p} label={p.name.split(" ")[0]} live={live.has(p.id)} size={two ? 48 : 64} href={`/people/${p.id}`} open={() => open(p.id)} />
        </li>
      ))}</ul>
    </div>
    {others.length > 0 && (
      <section className="mb-10" aria-labelledby="also"><h2 id="also" className="mb-3.5">Others who shared today</h2>
        <ul className="scroller snap-none gap-2">{others.map(p => <li key={p.id} className="w-21"><Person p={p} label={p.name} live size={64} href="" open={() => open(p.id)} /></li>)}</ul>
      </section>
    )}
    <Viewer me={me.id} sharers={sharers} seenBy={seenBy} at={at} go={setAt} />
  </>;
}

function Person({ p, label, live, size, href, open }: { p: Who; label: string; live: boolean; size: number; href: string; open: () => void }) {
  const face = (
    <span className="grid justify-items-center gap-1 text-center text-[.8125rem]/4 font-semibold">
      <span className={`rounded-full p-[3px] ${live ? "bg-[conic-gradient(from_210deg,#ffb21a,#ff5a36,#e0246a,#7b2ff2,#e0246a,#ffb21a)]" : ""}`}><span className={`block rounded-full ${live ? "border-3 border-canvas" : ""}`}><Avatar id={p.id} name={p.name} size={size} /></span></span>
      <span className="max-w-20 truncate">{label}</span>
    </span>
  );
  const press = "block transition-[scale] duration-500 ease-spring active:scale-90";
  return live ? <button type="button" onClick={open} className={`${press} mx-auto`}>{face}<span className="sr-only">, see what {label === "You" ? "you" : p.name} shared</span></button> : <Link href={href} className={press}>{face}</Link>;
}

/** Full screen, one moment at a time. Tap the right side for the next, the left side for the one before. Arrow keys and Escape work too. Nothing moves on by itself. */
function Viewer({ me, sharers, seenBy, at, go }: { me: number; sharers: Sharer[]; seenBy: Record<string, string>; at: { id: number; i: number } | null; go: (at: { id: number; i: number } | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const n = at ? sharers.findIndex(s => s.id === at.id) : -1, s = sharers[n], i = s ? Math.min(at!.i, s.moments.length - 1) : 0, m = s?.moments[i];
  useEffect(() => { const d = dialog.current!; if (m && !d.open) d.showModal(); if (!m && d.open) d.close(); }, [m]);
  const step = (by: 1 | -1) => {
    if (!s) return;
    if (s.moments[i + by]) return go({ id: s.id, i: i + by });
    const p = sharers[n + by];
    if (p) go({ id: p.id, i: by > 0 ? 0 : p.moments.length - 1 }); else if (by > 0) go(null);
  };
  const side = (by: 1 | -1, label: string, spot: string) => <button type="button" aria-label={label} onClick={() => step(by)} className={`absolute inset-y-0 ${spot} focus-visible:outline-white focus-visible:-outline-offset-6`} />;
  return (
    <dialog ref={dialog} aria-label={s ? `Shared by ${s.id === me ? "you" : s.name}` : "Moments"} onClose={() => go(null)}
      onKeyDown={e => { if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return; if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-canvas text-ink backdrop:bg-canvas open:[animation:bloom_.45s_var(--ease-out)]">
      {s && m && (
        <div className="mx-auto flex h-full max-w-lg flex-col gap-3 px-3 pt-[max(.75rem,env(safe-area-inset-top))] pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <div aria-hidden className="flex gap-1.5">{s.moments.map((x, k) => <span key={x.id} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-ink" : "bg-line"}`} />)}</div>
          <div className="flex items-center gap-3 px-1">
            <Avatar id={s.id} name={s.name} /><p className="min-w-0 flex-1"><b className="block truncate font-semibold">{s.id === me ? "You" : s.name}</b><span className="hint">{m.at}{s.moments.length > 1 && <span className="sr-only">, {i + 1} of {s.moments.length}</span>}</span></p>
            <form method="dialog"><button className="btn btn-line btn-small">Close</button></form>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-card">
            <div key={m.id} aria-live="polite" className="h-full [animation:turn-in_.45s_var(--ease-spring)]"><Face m={m} by={s.id} name={s.name} /></div>
            {side(-1, "Back", "left-0 w-1/3")}{side(1, "Next", "right-0 w-2/3")}
          </div>
          <div className="max-h-[55%] shrink-0 overflow-y-auto px-1">{s.id === me ? (
            <ActionForm action={end} quiet className="flex flex-wrap items-center justify-between gap-3">
              <input type="hidden" name="id" value={m.id} /><p className="hint">Shared with: {seenBy[m.audience!]}</p><Submit className="btn-danger btn-small" confirm="Delete this now?">Delete</Submit>
            </ActionForm>
          ) : <Flag key={m.id} kind="moment" id={m.id} />}</div>
        </div>
      )}
    </dialog>
  );
}
