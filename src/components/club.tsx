import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import type { Club } from "@/lib/db";
import { longDate } from "@/lib/format";
import { palette, sculpture, studio } from "@/lib/posters";

type Look = Pick<Club, "palette" | "texture">;
type ClubLook = Look & Pick<Club, "slug" | "name">;

/** A club's sculpture. `morph` lets it travel between this page and the club page; use it once per club on a page. */
export function Sculpture({ club, morph, className = "", sizes = "50vw", eager }: { club: Look & { slug?: string }; morph?: boolean; className?: string; sizes?: string; eager?: boolean }) {
  const img = <Image src={sculpture(club.texture)} alt="" width={900} height={900} sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} draggable={false} className={`sculpture ${className}`} />;
  return morph && club.slug ? <ViewTransition name={`club-${club.slug}`} share="morph" default="none">{img}</ViewTransition> : img;
}

/** A club on its own stage: studio colour, sculpture, name. */
export function ClubTile({ club, closes, className = "", big, morph = true, swing }: { club: ClubLook; closes?: string | null; className?: string; big?: boolean; morph?: boolean; swing?: boolean }) {
  return (
    <Link href={`/clubs/${club.slug}`} className={`tile ${swing ? "tile-turn" : ""} ${className}`} style={{ ...studio(club.palette), color: palette(club.palette).fg }}>
      <span className={`absolute inset-x-0 grid grid-rows-[minmax(0,1fr)] place-items-center ${closes ? (big ? "top-[21%]" : "top-[30%]") : "top-[4%]"} ${big ? "bottom-[24%]" : "bottom-[20%]"}`}>
        <span className={`grid size-full grid-rows-[minmax(0,1fr)] place-items-center ${swing ? "sculpture-swing" : ""}`}><Sculpture club={club} morph={morph} className="size-full object-contain" sizes={big ? "(min-width: 900px) 40vw, 85vw" : "(min-width: 900px) 22vw, 45vw"} /></span>
      </span>
      {closes && <span className={`absolute font-semibold ${big ? "top-5 left-5.5 text-lg/6" : "top-4 left-4 text-[.9375rem]/5"}`}>Auditions open<span className="block font-medium opacity-90">till {longDate(closes)}</span></span>}
      <span className={`display absolute font-bold tracking-[-.025em] ${big ? "right-5 bottom-4 left-5.5 text-[2.75rem]/[1.05]" : "right-3 bottom-3 left-4 text-[1.375rem]/[1.1]"}`}>{club.name}</span>
    </Link>
  );
}

/** A club as a ring. The coloured ring means auditions are open. */
export function ClubRing({ club, live }: { club: ClubLook; live?: boolean }) {
  return (
    <Link href={`/clubs/${club.slug}`} className="group block w-19 text-center">
      <span className={`mx-auto grid size-18 place-items-center rounded-full p-[3px] transition-[scale] duration-500 ease-spring group-active:scale-90 ${live ? "bg-[conic-gradient(from_210deg,#ffb21a,#ff5a36,#e0246a,#7b2ff2,#e0246a,#ffb21a)]" : "bg-line"}`}>
        <span className="grid size-full place-items-center rounded-full border-3 border-canvas" style={studio(club.palette)}>
          <Image src={sculpture(club.texture, "-s")} alt="" width={240} height={240} unoptimized className="size-[86%] object-contain" />
        </span>
      </span>
      <span className="mt-1.5 block truncate text-[.8125rem] font-medium">{club.name}{live && <span className="sr-only">, auditions open</span>}</span>
    </Link>
  );
}

/** Small picture of a club for lists. */
export function ClubSwatch({ club, size = 48 }: { club: Look; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-[32%]" style={{ width: size, height: size, ...studio(club.palette) }}>
      <Image src={sculpture(club.texture, "-s")} alt="" width={240} height={240} unoptimized className="size-[88%] object-contain" />
    </span>
  );
}

export type ThingName = "papers" | "chat" | "people" | "calendar" | "pass" | "stamp" | "flag" | "bell" | "cap" | "team"
  | "train" | "ticket" | "cake" | "circle" | "house" | "plate" | "trophy" | "fest" | "class";
/** A 3D object for a main action or place. */
export function Thing({ name, className = "", small = true }: { name: ThingName; className?: string; small?: boolean }) {
  return <Image src={`/3d/a-${name}${small ? "-s" : ""}.webp`} alt="" width={small ? 240 : 900} height={small ? 240 : 900} unoptimized={small} sizes="60vw" draggable={false} className={`sculpture ${small ? "sculpture-small" : ""} ${className}`} />;
}
