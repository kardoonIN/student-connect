"use client";
import { useState, type CSSProperties } from "react";

/** One letter on a split-flap board. When it changes, the old top half falls and the new letter comes with it. */
export function Flap({ letter, wait = 0, className }: { letter: string; wait?: number; className: string }) {
  const [[now, was], turn] = useState([letter, ""]);
  if (letter !== now) turn([letter, now]);
  const half = "absolute inset-0 grid place-items-center rounded-[inherit] bg-[inherit]", top = "[clip-path:inset(0_0_50%)]", bottom = "[clip-path:inset(50%_0_0)]", delay = { "--wait": `${wait}ms` } as CSSProperties;
  return (
    <span aria-hidden className={`relative grid place-items-center ${className}`}>
      <span className="invisible">{now}</span>
      <span className={`${half} ${top}`}>{now}</span>
      <span className={`${half} ${bottom}`}>{was}</span>
      <span key={now + "up"} className={`flap-bottom ${half} ${bottom}`} style={delay}>{now}</span>
      <span key={now + "down"} className={`flap-top ${half} ${top}`} style={delay}>{was}</span>
    </span>
  );
}

/** A count whose digits roll to the new number when it changes. */
export const Roll = ({ n }: { n: number }) => (
  <span className="inline-flex"><span className="sr-only">{n}</span>{[...String(n)].map((d, i, all) => (
    <span key={all.length - i} aria-hidden className="roll"><span style={{ translate: `0 ${-10 * +d}%` }} /></span>
  ))}</span>
);
