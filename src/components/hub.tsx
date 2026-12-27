import Image from "next/image";
import Link from "next/link";
import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import { palette, studio } from "@/lib/posters";
import { Thing, type ThingName } from "./club";

/** Every place has one colour. It is the same on its tile, on its own page and beside it in lists, so people learn it. */
const COLOUR: Record<ThingName, string> = {
  flag: "gulal", calendar: "sky", fest: "marigold", trophy: "peacock", house: "neel", cap: "lemon", bell: "jamun", stamp: "chalk",
  train: "neel", ticket: "jamun", people: "peacock", team: "lemon", pass: "mehndi", circle: "rose", cake: "mint",
  papers: "sky", chat: "mint", class: "chalk", plate: "marigold",
};
/** A colour as a surface. Text, buttons and links inside take colours that stay readable on it. */
export const surface = (colour: string) => {
  const { fg, bg } = palette(colour);
  return { ...studio(colour), color: fg, "--ink": fg, "--paper": bg, "--soft": fg, "--good": fg, "--alert": fg, "--marker": fg, "--on-marker": bg } as CSSProperties;
};
/** The colour of a place. */
export const tone = (thing: ThingName) => surface(COLOUR[thing]);

/** The object of a place. It travels from the tile you tap to the page that opens. Use it once per object on a page. */
export const Travelling = ({ name, className }: { name: ThingName; className: string }) => (
  <ViewTransition name={`thing-${name}`} share="morph" default="none"><Thing name={name} small={false} className={className} /></ViewTransition>
);

/** The place as a small coloured picture, for lists and shortcuts. `travels` sends its object to the page that opens: once per object on a page. */
export function ThingSwatch({ thing, className = "size-12", travels }: { thing: ThingName; className?: string; travels?: boolean }) {
  const object = <Image src={`/3d/a-${thing}-s.webp`} alt="" width={240} height={240} unoptimized draggable={false} className="size-[84%] object-contain" />;
  return <span className={`grid shrink-0 place-items-center overflow-hidden rounded-[32%] ${className}`} style={studio(COLOUR[thing])}>{travels ? <ViewTransition name={`thing-${thing}`} share="morph" default="none">{object}</ViewTransition> : object}</span>;
}

/** A place to go, as a poster: its colour, its name, one live line, and its object large enough to run off the edge. */
export function HubTile({ href, thing, title, line, live, wide }: { href: string; thing: ThingName; title: string; line: ReactNode; live?: boolean; wide?: boolean }) {
  return (
    <Link href={href} style={tone(thing)} className={`tile p-4 md:p-6 ${wide ? "col-span-2 min-h-44 md:min-h-68" : "min-h-52 md:min-h-68"}`}>
      <Travelling name={thing} className={`absolute ${wide ? "-right-3 -bottom-5 w-44 md:-right-2 md:-bottom-8 md:w-72" : "-right-4 -bottom-4 w-31 md:-right-5 md:-bottom-6 md:w-48"}`} />
      <span className={`relative block ${wide ? "max-w-[56%]" : ""}`}>
        <span className={`display block font-bold ${wide ? "text-[2.25rem]/9 md:text-6xl" : "text-[1.4375rem]/6 md:text-4xl"}`}>{title}</span>
        <span className={`mt-1.5 line-clamp-2 text-[.9375rem]/5 md:max-w-[24ch] md:text-base ${live ? "font-semibold" : ""}`}>{live && <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-current" />}{line}</span>
      </span>
    </Link>
  );
}

/** The top of a section: its colour across the whole screen, its name, one line and one main action. */
export function Stage({ thing, title, line, action }: { thing: ThingName; title: ReactNode; line: ReactNode; action?: ReactNode }) {
  return (
    <header style={tone(thing)} className={`@container relative isolate -mx-(--gutter) -mt-18 mb-8 flex ${action ? "min-h-84" : "min-h-68"} flex-col justify-end overflow-hidden rounded-b-[2.25rem] px-(--gutter) pt-20 pb-6 [corner-shape:squircle] md:mx-0 md:mt-0 md:mb-10 md:min-h-72 md:rounded-[2.25rem] md:p-11`}>
      <Travelling name={thing} className="absolute top-15 -right-6 -z-10 w-34 md:top-1/2 md:right-[4%] md:w-[min(34%,19rem)] md:-translate-y-1/2" />
      <h1 className="max-w-[9ch] text-[2.5rem]/[.95]! md:text-[clamp(3.25rem,9cqw,4.75rem)]/[.92]!">{title}</h1>
      <p className="mt-2 max-w-[30ch] text-lg/6 md:max-w-[46%] md:text-xl/7">{line}</p>
      {action && <div className="mt-5 flex flex-wrap gap-2.5">{action}</div>}
    </header>
  );
}
