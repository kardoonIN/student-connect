"use client";
import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { fill } from "@/lib/fill";
import type { Place } from "@/lib/places";

/**
 * A box for a town, with the towns that fit under it (the WAI-ARIA combobox pattern).
 * It is an ordinary text box first: without a connection, or for a village that is not in the list, what the person types is taken as it is.
 */
export function PlaceField({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  const id = useId(), box = useRef<HTMLInputElement>(null), ask = useRef<AbortController>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [found, setFound] = useState<Place[]>([]), [open, setOpen] = useState(false), [at, setAt] = useState(-1), [told, setTold] = useState("");
  const shown = open && found.length > 0;
  useEffect(() => () => { clearTimeout(timer.current); ask.current?.abort(); }, []);

  function look(text: string) {
    clearTimeout(timer.current); ask.current?.abort(); setAt(-1);
    if (text.trim().length < 2) { setFound([]); setTold(""); return; }
    timer.current = setTimeout(async () => {
      const mine = ask.current = new AbortController();
      try {
        const list = await (await fetch(`/api/places?q=${encodeURIComponent(text.trim().toLowerCase())}`, { signal: mine.signal })).json() as Place[];
        setFound(list); setOpen(true);
        setTold(list.length ? `${list.length} ${list.length === 1 ? "town" : "towns"}. Use the arrow keys to choose.` : "This place is not in our list. You can still use it.");
      } catch { /* No connection, or a newer letter came. The typed text stays. */ }
    }, 130);
  }
  const pick = (p: Place) => { fill(box.current!, p.label); clearTimeout(timer.current); ask.current?.abort(); setOpen(false); setFound([]); setTold(`${p.label} chosen.`); box.current!.focus(); };
  return (
    <div className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label className="label" htmlFor={id}>{label}</label>
      <input maxLength={90} {...input} ref={box} id={id} className="input" role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={id + "o"} aria-describedby={hint ? id + "h" : undefined}
        aria-activedescendant={shown && at >= 0 ? `${id}o${at}` : undefined} autoComplete="off"
        onInput={e => look(e.currentTarget.value)} onFocus={() => setOpen(true)} onKeyDown={e => {
          if (e.key === "Escape" && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
          else if (e.key === "Enter" && shown && at >= 0) { e.preventDefault(); pick(found[at]); }
          else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && found.length) { e.preventDefault(); setOpen(true); setAt(a => e.key === "ArrowDown" ? (a + 1) % found.length : a <= 0 ? found.length - 1 : a - 1); }
        }} />
      <ul id={id + "o"} role="listbox" aria-label="Towns" hidden={!shown} className="places">{found.map((p, i) => (
        // The press is stopped, so the box keeps the focus and the list does not close before the click.
        <li key={p.label} id={`${id}o${i}`} role="option" aria-selected={i === at} ref={el => { if (i === at) el?.scrollIntoView({ block: "nearest" }); }} onPointerDown={e => e.preventDefault()} onClick={() => pick(p)}>
          <b className="font-semibold">{p.label.split(",")[0]}</b><span className="hint block">{p.also && `${p.also}. `}{p.where}</span></li>
      ))}</ul>
      <p role="status" className={told.startsWith("This") ? "hint mt-1" : "sr-only"}>{told}</p>
      {hint && <p id={id + "h"} className="hint mt-1">{hint}</p>}
    </div>
  );
}
