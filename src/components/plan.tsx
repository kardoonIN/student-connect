import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { clock, shortDate } from "@/lib/format";
import { isVerified, type Viewer } from "@/lib/permissions";
import { TRANSPORT, type OutingType, type PlanRow } from "@/lib/plans";
import { sculpture, studio } from "@/lib/posters";
import { Avatar } from "./avatar";
import { Thing, type ThingName } from "./club";
import { tone } from "./hub";
import { Roll } from "./moving";
import { Empty } from "./ui";

/** Cuts two round notches out of one edge. Two pieces that meet at such an edge look like a ticket with a tear line. */
export function notch(edge: "top" | "bottom" | "left" | "right"): CSSProperties {
  const cut = (at: string) => `radial-gradient(circle .7rem at ${at}, #0000 96%, #000)`;
  const mask = edge === "top" || edge === "bottom"
    ? `${cut(edge === "top" ? "0 0" : "0 100%")} 0 0 / 51% 100% no-repeat, ${cut(edge === "top" ? "100% 0" : "100% 100%")} 100% 0 / 51% 100% no-repeat`
    : `${cut(edge === "left" ? "0 0" : "100% 0")} 0 0 / 100% 51% no-repeat, ${cut(edge === "left" ? "0 100%" : "100% 100%")} 0 100% / 100% 51% no-repeat`;
  return { mask, WebkitMask: mask };
}

const OUTING_LOOK: Record<OutingType, [colour: string, art: ThingName | null, shape?: string]> = {
  movie: ["peacock", "ticket"], concert: ["marigold", null, "vinyl"], food: ["brick", "plate"], trip: ["sky", null, "bridge"],
  match: ["jamun", "trophy"], exhibition: ["rose", null, "lens"], walk: ["chalk", null, "petals"], other: ["neel", "people"],
};
export const outingColour = (type: string) => OUTING_LOOK[type as OutingType][0];
export function OutingArt({ type, small = true, className = "" }: { type: string; small?: boolean; className?: string }) {
  const [, thing, shape] = OUTING_LOOK[type as OutingType];
  return thing ? <Thing name={thing} small={small} className={className} />
    : <Image src={sculpture(shape!, small ? "-s" : "")} alt="" width={small ? 240 : 900} height={small ? 240 : 900} unoptimized={small} sizes="60vw" draggable={false} className={`sculpture ${className}`} />;
}

/** Where I stand with this plan, and who it is for. */
export function PlanTags({ p }: { p: PlanRow }) {
  return (
    <>
      {p.waiting > 0 && <span className="tag tag-hot">{p.waiting} waiting</span>}
      {p.mine === "in" && <span className="tag tag-good">You are in</span>}
      {p.mine === "asked" && <span className="tag">You asked</span>}
      {!!p.women_only && <span className="tag">Women only</span>}
    </>
  );
}
const places = (p: PlanRow) => (p.status !== "open" ? "Closed" : p.left === null ? "" : p.left ? `${p.left} left` : "Full");

export function JourneyTicket({ p }: { p: PlanRow }) {
  return (
    <article className="relative flex transition-[scale] duration-500 ease-spring active:scale-98">
      <div className="min-w-0 flex-1 rounded-l-card bg-paper p-4.5" style={notch("right")}>
        <h3 className="text-lg/6 wrap-anywhere"><Link href={`/journeys/${p.id}`} className="after:absolute after:inset-0">{p.title}</Link></h3>
        <p className="hint mt-0.5">{TRANSPORT[p.transport as keyof typeof TRANSPORT]}{p.part && `, ${p.part.toLowerCase()}`}{p.number && <span className="block truncate">{p.number}</span>}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {p.starter && <span className="flex min-w-0 items-center gap-2 text-[.9375rem]"><Avatar id={p.starter.id} name={p.starter.name} size={28} /><span className="truncate">{p.mine === "starter" ? "You shared this" : p.starter.name}</span></span>}
          <PlanTags p={p} />
        </div>
      </div>
      <div className="grid w-20 shrink-0 place-content-center rounded-r-card border-l-2 border-dashed border-ink/20 text-center" style={{ ...tone("train"), ...notch("left") }}>
        <b className="display text-3xl/8 tabular-nums"><Roll n={p.count} /></b><span className="text-[.9375rem]/5">going</span>{places(p) && <span className="mt-1 text-[.8125rem]/4 text-ink/75">{places(p)}</span>}
      </div>
    </article>
  );
}

export function OutingTicket({ p }: { p: PlanRow }) {
  const seen = [p.starter, ...p.people].filter(x => !!x).slice(0, 3);
  return (
    <article className="relative flex min-h-40 transition-[scale] duration-500 ease-spring active:scale-98">
      <div className="grid w-28 shrink-0 place-items-center overflow-hidden rounded-l-card" style={{ ...studio(outingColour(p.type)), ...notch("right") }}><OutingArt type={p.type} className="w-26 max-w-none" /></div>
      <div className="flex min-w-0 flex-1 flex-col rounded-r-card border-l-2 border-dashed border-line bg-paper p-4.5" style={notch("left")}>
        <h3 className="line-clamp-2 text-lg/6 wrap-anywhere"><Link href={`/outings/${p.id}`} className="after:absolute after:inset-0">{p.title}</Link></h3>
        <p className="mt-1 text-[.9375rem]/5 font-semibold">{shortDate(p.on_date)}{p.at_time && `, ${clock(`${p.on_date}T${p.at_time}`)}`}</p>
        <p className="hint truncate">{p.to_place}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-[.9375rem]">
          <span aria-hidden className="flex -space-x-2">{seen.map(x => <span key={x.id} className="rounded-full ring-2 ring-paper"><Avatar id={x.id} name={x.name} size={28} /></span>)}</span>
          <span>{p.count} going{places(p) && `, ${places(p).toLowerCase()}`}</span><PlanTags p={p} />
        </div>
      </div>
    </article>
  );
}

/** What someone without a confirmed account sees in place of plans and posts. */
export function OnlyConfirmed({ v, thing, next, children }: { v: Viewer | null; thing: ThingName; next: string; children: ReactNode }) {
  return isVerified(v) ? null : (
    <Empty picture={<Thing name={thing} />} action={!v && <div className="flex flex-wrap gap-3"><Link href={`/signin?next=${next}`} className="btn">Sign in</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}>
      {children} {v ? "This opens after the student council confirms your account." : "Sign in to start."}</Empty>
  );
}
