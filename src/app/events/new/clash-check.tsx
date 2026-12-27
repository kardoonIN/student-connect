"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Clash } from "@/lib/clashes";
import { clock, shortDate } from "@/lib/format";
import { findClashes } from "../actions";

const KEYS = ["day", "from", "to", "venue", "fest", "id"] as const;
/** Looks for other events as soon as the date, times and venue are filled in. `skip` holds the details the event has now, which need no second look. */
export function ClashCheck({ skip }: { skip?: Partial<Record<typeof KEYS[number], string>> }) {
  const ref = useRef<HTMLDivElement>(null), [found, setFound] = useState<Clash[]>([]);
  const same = skip && JSON.stringify(skip);
  useEffect(() => {
    const form = ref.current!.closest("form")!, old = same ? JSON.parse(same) as NonNullable<typeof skip> : null;
    let timer = 0, asked = "", run = 0;
    const look = () => {
      const data = new FormData(form), now = Object.fromEntries(KEYS.map(k => [k, String(data.get(k) ?? "")])) as Record<typeof KEYS[number], string>;
      const key = JSON.stringify(now), me = ++run;
      if (!now.day || !now.from || !now.to || (old && ["day", "from", "to", "venue"].every(k => now[k as "day"].trim() === old[k as "day"]))) { asked = ""; setFound([]); return; }
      if (key === asked) return;
      asked = key;
      // No answer, for example without internet, is fine here: the server looks again when the event is sent.
      findClashes(now).then(c => { if (me === run) setFound(c); }, () => { asked = ""; });
    };
    const soon = () => { clearTimeout(timer); timer = window.setTimeout(look, 500); };
    // Sending looks again too, in case another event took the hall in between.
    const sent = () => { asked = ""; soon(); };
    form.addEventListener("input", soon); form.addEventListener("submit", sent); soon();
    return () => { clearTimeout(timer); run++; form.removeEventListener("input", soon); form.removeEventListener("submit", sent); };
  }, [same]);
  const hall = found.filter(c => c.hall), sure = hall.filter(c => c.sure), rest = found.filter(c => !c.hall);
  return (
    <div ref={ref} aria-live="polite" className="grid gap-3 empty:hidden">
      {hall.length > 0 && <div className="rounded-inner bg-alert/10 p-4">
        <p className="font-semibold text-alert">{sure.length ? "This venue is taken at that time" : "Someone else asked for this venue"}</p>
        <ul className="mt-1.5 grid gap-1.5">{hall.map((c, i) => <li key={i}>{c.title ? <Row c={c} /> : "Another event at that time is waiting for the council. The council decides who gets it."}</li>)}</ul>
        {sure.length > 0 && <label key={sure.map(c => c.id).join()} className="mt-3 flex min-h-11 items-start gap-3 font-semibold"><input type="checkbox" name="anyway" value="1" required className="size-6 shrink-0" />We asked them, and both can use it</label>}
      </div>}
      {rest.length > 0 && <div className="rounded-inner bg-wash p-4">
        <p className="font-semibold">Also happening at that time</p>
        <ul className="mt-1.5 grid gap-1.5">{rest.slice(0, 3).map((c, i) => <li key={i}><Row c={c} /></li>)}</ul>
        <p className="hint mt-1.5">{rest.length > 3 && `And ${rest.length - 3} more. `}You can still go on, but some people will have to choose.</p>
      </div>}
    </div>
  );
}
const Row = ({ c }: { c: Clash }) => <><Link href={`/events/${c.id}`} target="_blank" className="link wrap-anywhere">{c.title}<span className="sr-only"> (opens in a new tab)</span></Link>, {c.by}. {shortDate(c.starts_at)}, {clock(c.starts_at)} to {clock(c.ends_at)}, {c.venue}{c.sure ? "" : ", waiting for the council"}</>;
