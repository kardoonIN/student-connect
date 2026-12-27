"use client";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";

/** List and conversation: side by side on a wide screen, one at a time on a small one. */
export function Shell({ list, children }: { list: ReactNode; children: ReactNode }) {
  const open = useSelectedLayoutSegment();
  const router = useRouter();
  const shown = useRef(open);
  // A layout keeps its old content between pages, so ask for a fresh list when the chat changes.
  useEffect(() => {
    if (shown.current !== open) { shown.current = open; router.refresh(); }
  }, [open, router]);
  return (
    <div className="lg:gutter lg:grid lg:h-[calc(100dvh-5.5rem)] lg:grid-cols-[23rem_1fr] lg:gap-4 lg:pb-4">
      <div className={`lg:card lg:block lg:overflow-y-auto ${open ? "hidden" : ""}`}>{list}</div>
      <div className={`min-w-0 lg:card lg:block lg:overflow-hidden ${open ? "" : "hidden"}`}>{children}</div>
    </div>
  );
}

const Query = createContext("");

/** The chat list. A long one gets a search field that hides every chat with another name. */
export function Search({ on, title, action, className, children }: { on: boolean; title: ReactNode; action: ReactNode; className: string; children: ReactNode }) {
  const [q, setQ] = useState("");
  return (
    <div className={`group/list ${className}`}>
      {title}
      <div className="mb-6 flex gap-2 lg:px-1">{on && <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-soft"><Icon name="search" size={21} /></span>
        <input type="search" aria-label="Search your chats" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} className="input min-h-12 rounded-full border-transparent bg-ink/7 pr-3 pl-12" />
      </div>}{action}</div>
      <Query value={q.trim().toLowerCase()}>{children}</Query>
      <p role="status" className="px-3 text-soft">{q.trim() && <span className="group-has-[li]/list:hidden">No chat has this name. To write to someone new, use Find people.</span>}</p>
    </div>
  );
}

/** Clubs I am not in, folded away until I ask or search. */
export function Fold({ more, children }: { more: string; children: ReactNode }) {
  const searching = !!useContext(Query);
  return (
    <details open={searching || undefined} className="group/clubs mb-6 not-has-[li]:hidden">
      <summary className={`chip lg:bg-wash [&::-webkit-details-marker]:hidden ${searching ? "hidden!" : ""}`}><span className="group-open/clubs:hidden">Show {more}</span><span className="hidden group-open/clubs:inline">Hide other clubs</span></summary>
      <div className={searching ? "" : "mt-3"}>{children}</div>
    </details>
  );
}

export function ChannelItem({ slug, name, children }: { slug: string; name: string; children: ReactNode }) {
  const here = useSelectedLayoutSegment() === slug;
  if (!name.toLowerCase().includes(useContext(Query))) return null;
  return (
    <li><Link href={`/chat/${slug}`} aria-current={here ? "page" : undefined}
      className="group flex min-h-17 items-center gap-3 rounded-[1.375rem] px-3 py-2.5 transition-colors duration-200 hover:bg-wash aria-[current=page]:bg-marker aria-[current=page]:text-on-marker">{children}</Link></li>
  );
}
