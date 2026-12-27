"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { fromWheels, nextFive, realDay, toWheels, within } from "@/lib/calendar";
import { fill } from "@/lib/fill";
import { clock, longDate, nowIST, todayIST } from "@/lib/format";

const ROW = 34, MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HOURS = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"], MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")), DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));

/**
 * One column that turns like the wheel on an iPhone. Where it stands is the scroll position, so a finger, a mouse and the arrow keys all work alike.
 * `loop` goes round without an end. Rows that are `off` cannot be chosen: whoever holds the answer moves `at` back, and the wheel rolls there.
 */
function Wheel({ label, items, at, set, loop, off }: { label: string; items: string[]; at: number; set: (i: number) => void; loop?: boolean; off?: (i: number) => boolean }) {
  const n = items.length, home = loop ? n : 0, rows = loop ? [...items, ...items, ...items] : items;
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined), dragged = useRef(false), box = useRef<HTMLDivElement>(null), placed = useRef(false);
  const row = (el: HTMLElement) => Math.max(0, Math.min(rows.length - 1, Math.round(el.scrollTop / ROW)));
  const roll = (el: HTMLElement, to: number) => el.scrollTo({ top: to * ROW, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  useLayoutEffect(() => {
    const el = box.current!, here = row(el);
    if (!placed.current) { placed.current = true; el.scrollTop = (home + at) * ROW; } else if (here % n !== at) roll(el, here - (here % n) + at);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new answer moves the wheel
  return (
    <div ref={box} role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={at} aria-valuetext={items[at]} className="wheel"
      onScroll={e => {
        const el = e.currentTarget, i = row(el);
        if (i % n !== at) { set(i % n); navigator.vibrate?.(3); }
        clearTimeout(rest.current);
        // Standing still: go back to the middle copy, so there is always more to turn in both directions.
        rest.current = setTimeout(() => { if (loop && Math.floor(i / n) !== 1) el.scrollTop = (n + (i % n)) * ROW; }, 160);
      }}
      onKeyDown={e => {
        const to = { ArrowUp: row(e.currentTarget) - 1, ArrowDown: row(e.currentTarget) + 1, Home: home, End: home + n - 1 }[e.key];
        if (to !== undefined) { e.preventDefault(); e.currentTarget.scrollTop = to * ROW; }
      }}
      onPointerDown={e => {
        dragged.current = false;
        if (e.pointerType !== "mouse") return;
        const el = e.currentTarget, y = e.clientY, top = el.scrollTop;
        const move = (m: PointerEvent) => { if (Math.abs(m.clientY - y) > 3) { dragged.current = true; el.style.scrollSnapType = "none"; } el.scrollTop = top + y - m.clientY; };
        const up = () => { removeEventListener("pointermove", move); el.style.scrollSnapType = ""; };
        addEventListener("pointermove", move); addEventListener("pointerup", up, { once: true });
      }}
      onClick={e => {
        if (dragged.current) return;
        const el = e.currentTarget, r = el.getBoundingClientRect();
        roll(el, row(el) + Math.round((e.clientY - r.top - r.height / 2) / ROW));
      }}>
      {rows.map((t, i) => <span key={i} aria-hidden data-on={i % n === at || undefined} data-off={off?.(i % n) || undefined}>{t}</span>)}
    </div>
  );
}

/** Takes an answer away that may stay empty. */
const Clear = ({ children, clear }: { children: ReactNode; clear?: () => void }) => clear && <button type="button" className="mx-auto mt-1 flex min-h-11 items-center px-4 text-tint" onClick={clear}>{children}</button>;

type Card = { value: string; put: (v: string) => void; clear?: () => void };

/** Turning the wheels is the answer, as on an iPhone. A tap outside closes the card. */
function Clock({ value, put, clear }: Card) {
  const [w, setW] = useState(() => toWheels(value || nextFive(nowIST().slice(11)))), first = useRef(!value);
  useEffect(() => { if (first.current) { first.current = false; put(fromWheels(w)); } });
  const turn = (part: Partial<typeof w>) => { const now = { ...w, ...part }; setW(now); put(fromWheels(now)); };
  return (
    <>
      <div className="wheels grid-cols-[4rem_4rem_4rem]">
        <Wheel loop label="Hour" items={HOURS} at={w.hour} set={hour => turn({ hour })} />
        <Wheel loop label="Minute" items={MINUTES} at={w.minute} set={minute => turn({ minute })} />
        <Wheel label="am or pm" items={["am", "pm"]} at={w.pm} set={pm => turn({ pm })} />
      </div>
      <Clear clear={clear}>Remove time</Clear>
    </>
  );
}

/** Day, month and year. A day that does not exist or may not be chosen is dim, and the wheels roll back from it to the nearest good one. */
function DateWheels({ value, put, min, max, years }: Card & { min?: string; max?: string; years?: string[] }) {
  const [at, setAt] = useState(value), first = useRef(true), [y, m, d] = at.split("-"), good = (v: string) => within(realDay(v), min, max), two = (i: number) => String(i + 1).padStart(2, "0");
  useEffect(() => { if (first.current) { first.current = false; put(at); } });
  useEffect(() => { const to = within(realDay(at), min, max); if (to === at) return; const t = setTimeout(() => setAt(to), 350); return () => clearTimeout(t); }, [at, min, max]);
  const turn = (v: string) => { setAt(v); put(good(v)); };
  // In December, "January" means the next one: the year follows the month when only another year has it.
  const inMonth = (i: number) => [y, String(+y + 1), String(+y - 1)].filter(n => n === y || years?.includes(n)).map(n => `${n}-${two(i)}`).find(v => good(`${v}-${d}`).startsWith(v));
  return (
    <div className={`wheels ${years ? "grid-cols-[3.25rem_8rem_4.5rem]" : "grid-cols-[4rem_8.5rem]"}`}>
      <Wheel loop label="Day" items={DAYS} at={Number(d) - 1} set={i => turn(`${y}-${m}-${two(i)}`)} off={i => good(`${y}-${m}-${two(i)}`) !== `${y}-${m}-${two(i)}`} />
      <Wheel loop label="Month" items={MONTHS} at={Number(m) - 1} set={i => turn(`${inMonth(i) ?? `${y}-${two(i)}`}-${d}`)} off={i => !inMonth(i)} />
      {years && <Wheel label="Year" items={years} at={years.indexOf(y)} set={i => turn(`${years[i]}-${m}-${d}`)} />}
    </div>
  );
}

function Calendar({ value, put, clear, min, max }: Card & { min?: string; max?: string }) {
  const today = todayIST(), [start] = useState(() => value || within(today, min, max)), now = Number(today.slice(0, 4)), y = Number(start.slice(0, 4));
  const from = Math.min(y, Number(min?.slice(0, 4) ?? now)), till = Math.max(y, Number(max?.slice(0, 4) ?? now + 5));
  return (
    <>
      <p aria-live="polite" className="pt-1 text-center font-semibold">{new Date(value || start).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}</p>
      <DateWheels value={start} put={put} min={min} max={max} years={Array.from({ length: till - from + 1 }, (_, i) => String(from + i))} />
      <Clear clear={clear}>Remove date</Clear>
    </>
  );
}

/** Opens and closes the small card beside its pill. A tap outside or Escape closes it. The Done button shows for the keyboard and for screen readers. */
function useSheet() {
  const box = useRef<HTMLDialogElement>(null), id = useId(), [open, setOpen] = useState(false);
  const close = () => box.current!.close();
  return {
    open, close, anchor: { anchorName: `--when${id}` },
    // Shown first and filled in the same moment, because the wheels need a visible place to stand. Keys go straight to the first wheel.
    show: (byKey?: boolean) => { const d = box.current!; d.showModal(); flushSync(() => setOpen(true)); if (byKey) d.querySelector<HTMLElement>("[tabindex='0']")!.focus(); },
    sheet: (title: string, inside: () => ReactNode) => (
      <dialog ref={box} aria-label={open ? title : undefined} className="ask when" style={{ positionAnchor: `--when${id}` }} onClose={() => setOpen(false)} onClick={e => { if (e.target === e.currentTarget) close(); }}>
        {open && <div className="p-3">{inside()}<button type="button" className="btn btn-small sr-only focus-visible:not-sr-only" onClick={close}>Done</button></div>}
      </dialog>),
  };
}

/** The answer as a small pill. */
const Face = ({ children, open, empty, onClick }: { children: ReactNode; open: boolean; empty: boolean; onClick: () => void }) => (
  <span aria-hidden onClick={onClick} className="face" data-open={open || undefined} data-empty={empty || undefined}>{children}</span>
);

/** What a box holds now, also when a draft, a button or a form reset changed it. Null until the page is live. */
export function useTyped(find: () => HTMLInputElement | null) {
  const watch = useCallback((tell: () => void) => {
    const box = find()!, form = box.form, late = () => setTimeout(tell);
    box.addEventListener("input", tell); form?.addEventListener("reset", late);
    return () => { box.removeEventListener("input", tell); form?.removeEventListener("reset", late); };
  }, [find]);
  return useSyncExternalStore(watch, () => find()?.value ?? "", () => null);
}

/**
 * A date or a time. The browser's own box stays underneath, so typing, limits, drafts and pages without JavaScript work as before.
 * On top it shows the date the way we write it, and a tap opens our own wheels. Its place is a row of `.fields`.
 */
export function When({ label, type, describedBy, ...input }: ComponentProps<"input"> & { label: string; type: "date" | "time"; describedBy?: string }) {
  const el = useRef<HTMLInputElement>(null), [typing, setTyping] = useState(false), id = useId(), { sheet, show, close, open: shown, anchor } = useSheet();
  const value = useTyped(useCallback(() => el.current, []));
  const open = (byKey?: boolean) => { if (!el.current!.matches(":disabled")) show(byKey); };
  const put = (v: string) => { fill(el.current!, v); setTyping(false); };
  const shared = { value: value ?? "", put, clear: value && !input.required ? () => { put(""); close(); } : undefined };
  return (
    <>
      <label className="label" htmlFor={id} onClick={e => { e.preventDefault(); open(); }}>{label}</label>
      <div className="pill" data-face={(value !== null && !typing) || undefined} style={anchor}>
        <input {...input} ref={el} id={id} type={type} className="input" aria-describedby={describedBy} onBlur={() => setTyping(false)} onKeyDown={e => {
          if (e.key === " " || e.key === "F4" || (e.altKey && e.key === "ArrowDown")) { e.preventDefault(); open(true); }
          else if (/^(\d|Arrow.*|Backspace|Delete)$/.test(e.key)) setTyping(true);
        }} />
        {value !== null && !typing && <Face open={shown} empty={!value} onClick={() => open()}>{!value ? "Choose" : type === "time" ? clock(`2000-01-01T${value}`) : longDate(value)}</Face>}
      </div>
      {sheet(label.replace(" (optional)", ""), () => type === "time" ? <Clock {...shared} /> : <Calendar {...shared} min={input.min as string | undefined} max={input.max as string | undefined} />)}
    </>
  );
}

/** A birthday: day and month on two wheels, sent as `day` and `month`. We never ask for the year. */
export function Birthday({ value }: { value: string }) {
  const [now, setNow] = useState<{ day: number; month: number } | null>(value ? { month: Number(value.slice(0, 2)), day: Number(value.slice(3)) } : null), { sheet, show, close, open, anchor } = useSheet(), id = useId();
  return (
    <div className="fields"><div>
      <p className="label" id={id + "l"}>Day and month</p>
      <div className="pill" style={anchor}><button type="button" aria-labelledby={`${id}l ${id}v`} aria-haspopup="dialog" className="face" data-open={open || undefined} data-empty={!now || undefined} onClick={e => show(!e.detail)}>
        <span id={id + "v"}>{now ? `${now.day} ${MONTHS[now.month - 1]}` : "Choose"}</span></button></div>
      <input type="hidden" name="day" value={now?.day ?? ""} /><input type="hidden" name="month" value={now?.month ?? ""} />
      {sheet("Birthday", () => <>
        {/* 2000 was a leap year, so 29 February can be chosen. */}
        <DateWheels value={`2000-${String(now?.month ?? 1).padStart(2, "0")}-${String(now?.day ?? 1).padStart(2, "0")}`} put={v => setNow({ month: Number(v.slice(5, 7)), day: Number(v.slice(8)) })} />
        <Clear clear={now ? () => { setNow(null); close(); } : undefined}>Remove birthday</Clear>
      </>)}
    </div></div>
  );
}
