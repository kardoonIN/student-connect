"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Sculpture, type ThingName } from "./club";
import { surface, tone, Travelling } from "./hub";

/** What stands on top of a page: an object of the app, or a club's or fest's own colour and sculpture. */
export type Mark = ThingName | { slug?: string; palette: string; texture: string };

// The first match wins, so a page inside a place can have its own object.
const PLACES: [RegExp, ThingName][] = [
  [/^\/(pass|pass-on|signin|register|verify|reset|two-step)(\/|$)|\/(pass|scan)$/, "pass"],
  [/^\/help$/, "chat"], [/^\/(council|terms)(\/|$)/, "stamp"], [/^\/(notifications|notices)(\/|$)|\/updates$/, "bell"],
  [/^\/(clubs|updates)(\/|$)/, "flag"], [/^\/events(\/|$)/, "calendar"], [/^\/fests(\/|$)/, "fest"], [/^\/sports(\/|$)/, "trophy"],
  [/^\/hostel\/menu$/, "plate"], [/^\/hostel(\/|$)/, "house"], [/^\/(placements|start)(\/|$)/, "cap"],
  [/^\/journeys(\/|$)/, "train"], [/^\/outings(\/|$)/, "ticket"], [/^\/people(\/|$)/, "people"], [/^\/team-up(\/|$)/, "team"],
  [/^\/circle(\/|$)/, "circle"], [/^\/birthdays(\/|$)/, "cake"], [/^\/class(\/|$)/, "class"], [/^\/(study\/|search)/, "papers"],
];
export const thingOf = (path: string) => PLACES.find(([p]) => p.test(path))?.[1];

/** The coloured top of a working page: its title and its object, in the colour of the place it belongs to. */
export function Band({ title, mark }: { title: ReactNode; mark?: Mark }) {
  const path = usePathname(), m = mark ?? thingOf(path) ?? "stamp";
  const size = "pointer-events-none absolute -right-5 -bottom-5 -z-10 size-40 md:right-6 md:-bottom-6 md:size-52";
  return (
    <header data-band style={typeof m === "string" ? tone(m) : surface(m.palette)} className="relative isolate -mx-(--gutter) -mt-19 flex min-h-52 flex-col justify-end overflow-hidden rounded-b-[2.25rem] px-(--gutter) pt-20 pb-5.5 [corner-shape:squircle] md:mx-0 md:mt-0 md:min-h-48 md:rounded-[2.25rem] md:p-9">
      {typeof m === "string" ? <Travelling name={m} className={size} /> : <Sculpture club={m} morph eager className={`object-contain ${size}`} sizes="15rem" />}
      <h1 className="max-w-[calc(100%-7.5rem)] wrap-anywhere md:max-w-[62%] md:text-[3.25rem]!">{title}</h1>
    </header>
  );
}
