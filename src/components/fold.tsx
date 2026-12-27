import type { ReactNode } from "react";

/** The line you tap to open a `<details>`: bold words and a small arrow that turns. */
export const Summary = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <summary className={`flex min-h-11 list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden ${className}`}><span>{children}</span>
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-soft transition-[rotate] duration-300 [details[open]>summary>&]:rotate-180"><path d="m5 8 5 5 5-5" /></svg></summary>
);
