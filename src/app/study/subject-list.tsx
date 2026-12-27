"use client";
import Link from "next/link";
import { useState } from "react";
import type { Subject } from "@/college/subjects";

type Item = Subject & { papers?: number };
/** The subjects of one semester with a box to find one by name or code. A tap opens `link` with the name at its end, or calls `onPick`. */
export function SubjectList({ subjects, link, onPick }: { subjects: Item[]; link?: string; onPick?: (s: Item) => void }) {
  const [find, setFind] = useState(""), words = find.trim().toLowerCase();
  const shown = subjects.filter(s => `${s.code ?? ""} ${s.name}`.toLowerCase().includes(words));
  const row = "flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left font-semibold hover:bg-paper";
  return (
    <div className="overflow-hidden rounded-inner bg-wash">
      <div className="p-2"><input type="search" aria-label="Find a subject by name or code" placeholder="Find by name or code" className="input" autoComplete="off" value={find}
        onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} /></div>
      <ul className="max-h-80 overflow-y-auto overscroll-contain pb-2">{shown.map(s => {
        const inside = <><span className="min-w-0 wrap-anywhere">{s.name}</span><span className="hint shrink-0 font-normal">{s.papers ? `${s.papers} ${s.papers === 1 ? "paper" : "papers"}` : s.code}</span></>;
        return <li key={s.name}>{link ? <Link href={link + encodeURIComponent(s.name)} className={row}>{inside}</Link> : <button type="button" className={row} onClick={() => onPick?.(s)}>{inside}</button>}</li>;
      })}</ul>
      <p role="status" className="px-4 pb-4 empty:hidden">{!shown.length && "No subject in this semester has that name or code."}</p>
    </div>
  );
}
