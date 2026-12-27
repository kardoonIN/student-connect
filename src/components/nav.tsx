"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export type Item = { href: string; label: string; icon: IconName; count?: number };

// Each main place and the sections inside it. This decides which tab is lit and where Back goes.
const INSIDE: Record<string, string[]> = {
  "/campus": ["/clubs", "/events", "/fests", "/sports", "/hostel", "/notices", "/updates", "/council", "/help", "/placements", "/pass"],
  "/together": ["/people", "/team-up", "/journeys", "/outings", "/pass-on", "/circle", "/birthdays"],
  "/study": ["/class"],
};

const Count = ({ n, className = "" }: { n?: number; className?: string }) => !n ? null :
  <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-hot px-1 text-xs font-bold text-on-hot tabular-nums ${className}`}>{n > 9 ? "9+" : n}<span className="sr-only"> unread</span></span>;

const under = (path: string, href: string) => path === href || path.startsWith(href + "/");
const active = (path: string, href: string) => (href === "/" ? path === "/" : under(path, href) || (INSIDE[href] ?? []).some(p => under(path, p)));
/** Club and fest pages fill the screen with their sculpture, so the bars float on top of it. */
const immersive = (path: string) => /^\/(clubs\/(?!new$)|fests\/)[^/]+$/.test(path);
/** An open conversation uses the whole phone screen. */
const talking = (path: string) => /^\/chat\/[^/]+$/.test(path);

/** The five main pages. On a phone their big title sits beside the buttons of the top bar. */
const isRoot = (path: string) => ["/", "/campus", "/together", "/study", "/chat"].includes(path);

/** Where Back goes: one level up. Pages without a level of their own go to a sensible neighbour. */
function parent(path: string): string | null {
  if (isRoot(path)) return null;
  if (path.startsWith("/pass/")) return "/events";
  if (path.startsWith("/reset/")) return "/signin";
  return Object.keys(INSIDE).find(hub => INSIDE[hub].includes(path)) ?? (path.slice(0, path.lastIndexOf("/")) || "/");
}

/** Floating bar at the bottom of a phone. The highlight slides to the page you open. */
export function Dock({ items }: { items: Item[] }) {
  const path = usePathname(), at = items.findIndex(i => active(path, i.href));
  // The page that shows when the internet drops.
  useEffect(() => { navigator.serviceWorker?.register("/sw.js").catch(() => {}); }, []);
  if (talking(path)) return null;
  return (
    <nav aria-label="Main" className="glass fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-30 mx-auto grid max-w-md auto-cols-fr grid-flow-col rounded-full p-1.5 md:hidden">
      <span aria-hidden className={`absolute inset-y-1.5 left-1.5 rounded-full bg-ink/9 transition-[translate,opacity] duration-600 ease-spring ${at < 0 ? "opacity-0" : ""}`}
        style={{ width: `calc((100% - .75rem) / ${items.length})`, translate: `${Math.max(at, 0) * 100}% 0` }} />
      {items.map((i, n) => (
        <Link key={i.href} href={i.href} aria-current={n === at ? "page" : undefined}
          className="relative flex min-h-13 flex-col items-center justify-center text-[.75rem]/4 font-semibold text-soft transition-colors duration-200 aria-[current=page]:text-ink">
          <Icon name={i.icon} filled={n === at} />{i.label}<Count n={i.count} className="absolute top-0.5 left-[calc(50%+.375rem)]" />
        </Link>
      ))}
    </nav>
  );
}

/** The page's own title once it has scrolled away, an empty text while it is leaving, and null at the top of the page. */
function useScrolledTitle() {
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    const look = () => {
      const h1 = document.querySelector<HTMLElement>("#main h1");
      setTitle(scrollY < 8 ? null : h1 && h1.getBoundingClientRect().bottom < 28 ? h1.innerText.replace(/\s+/g, " ") : "");
    };
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  return title;
}

export function TopBar({ items, tools, landing }: { items: Item[]; tools: ReactNode; landing: boolean }) {
  const path = usePathname(), up = parent(path), deep = immersive(path), title = useScrolledTitle(), home = landing && path === "/";
  return (
    <header data-root={isRoot(path) || undefined} data-home={path === "/" || undefined} className={`group/top pointer-events-none fixed inset-x-0 top-0 z-30 *:pointer-events-auto ${talking(path) ? "hidden md:block" : ""}`}>
      {!deep && <div aria-hidden className={`pointer-events-none! absolute inset-0 -bottom-3 bg-canvas/75 mask-b-from-70% backdrop-blur-xl transition-opacity duration-300 md:hidden ${title === null ? "opacity-0" : ""}`} />}
      <div className="gutter pointer-events-none! relative flex h-16 items-center justify-between gap-4 *:pointer-events-auto md:grid md:h-22 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-2.5">
          {up && <Link href={up} aria-label="Back" className={`glass -ml-1 grid size-11 shrink-0 place-items-center rounded-full ${talking(path) ? "lg:hidden" : ""}`}><Icon name="back" /></Link>}
          {(!deep || !up) && <Link href="/" className={`display inline-grid min-h-11 content-center rounded-full text-xl font-bold tracking-[-.025em] md:glass md:grid md:h-12 md:place-items-center md:px-5 ${home ? "" : "max-md:hidden"}`}>Student Connect</Link>}
          {!deep && !home && <span aria-hidden className={`truncate text-[1.0625rem] font-semibold transition-[opacity,translate] duration-300 ease-out md:hidden ${title ? "" : "translate-y-2 opacity-0"}`}>{title}</span>}
        </div>
        <nav aria-label="Main" className="glass hidden rounded-full p-1 md:flex">
          {items.map(i => (
            <Link key={i.href} href={i.href} aria-current={active(path, i.href) ? "page" : undefined}
              className="grid min-h-10 place-items-center rounded-full px-4.5 font-semibold transition-colors duration-200 hover:bg-ink/7 aria-[current=page]:bg-ink/9"><span className="flex items-center gap-1.5">{i.label}<Count n={i.count} /></span></Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2 justify-self-end">{tools}</div>
      </div>
    </header>
  );
}

export function Main({ children, landing }: { children: ReactNode; landing: boolean }) {
  const path = usePathname(), root = isRoot(path) && !(landing && path === "/");
  return <main id="main" data-root={root || undefined} data-deep={immersive(path) || undefined} className={`overflow-x-clip ${talking(path) ? "md:pt-22" : `pb-24 md:pb-0 ${immersive(path) ? "" : root ? "md:pt-22" : "pt-16 md:pt-22"}`}`}>{children}</main>;
}
