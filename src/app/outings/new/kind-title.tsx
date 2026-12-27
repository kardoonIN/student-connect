"use client";
import { useRef, useState, type ReactNode } from "react";
import { Field } from "@/components/form";
import { fill } from "@/lib/fill";

type Kind = { id: string; name: string; art: ReactNode; ideas: string[] };
/** What kind of outing it is. The kind also writes a first title, until the person writes their own. */
export function KindAndTitle({ kinds, start }: { kinds: Kind[]; start: string }) {
  const [kind, setKind] = useState(start), box = useRef<HTMLDivElement>(null), ideas = kinds.find(k => k.id === kind)!.ideas;
  function choose(k: Kind) {
    setKind(k.id);
    const title = box.current!.querySelector("input")!;
    if (!title.value.trim() || kinds.some(x => x.ideas.includes(title.value))) fill(title, k.ideas[0] ?? "");
  }
  return (
    <>
      <fieldset><legend className="label">What are you planning?</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{kinds.map(k => (
          <label key={k.id} className="grid min-h-28 cursor-pointer place-items-center content-center gap-1.5 rounded-inner bg-wash p-2 text-center text-[.9375rem]/5 font-semibold transition-[scale,background-color,color] duration-300 ease-spring active:scale-95 has-checked:bg-marker has-checked:text-on-marker has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
            <input type="radio" name="type" value={k.id} checked={k.id === kind} onChange={() => choose(k)} className="sr-only" />{k.art}{k.name}
          </label>
        ))}</div>
      </fieldset>
      <div ref={box}><Field label="Title" name="title" required minLength={5} maxLength={80} defaultValue={kinds.find(k => k.id === start)!.ideas[0]} autoComplete="off" ideas={ideas} /></div>
    </>
  );
}
