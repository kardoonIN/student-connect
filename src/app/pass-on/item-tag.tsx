import Link from "next/link";
import type { CSSProperties } from "react";
import { plural, todayIST, utcToIST } from "@/lib/format";
import { LISTING_KINDS, type ListingRow } from "@/lib/listings";
import { palette, studio } from "@/lib/posters";

const COLOUR = { lost: "gulal", found: "mint", give: "sky", lend: "lemon", sell: "marigold", want: "rose" } as const;
/** The shape of a tag tied to a thing: cut corners on top, and a hole for the string. */
const TAG: CSSProperties = { clipPath: "polygon(1.75rem 0, calc(100% - 1.75rem) 0, 100% 1.75rem, 100% 100%, 0 100%, 0 1.75rem)", mask: "radial-gradient(circle .5rem at 50% 1.25rem, #0000 94%, #000)" };
export const kindLook = (kind: ListingRow["kind"]): CSSProperties => ({ ...studio(COLOUR[kind]), color: palette(COLOUR[kind]).fg });

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const posted = (l: Pick<ListingRow, "created_at">) => {
  const n = Math.round((Date.parse(todayIST()) - Date.parse(utcToIST(l.created_at).slice(0, 10))) / 86400000);
  return n < 1 ? "Today" : n === 1 ? "Yesterday" : `${plural(n, "day")} ago`;
};

export function ItemTag({ l }: { l: ListingRow }) {
  return (
    <article className="relative h-full transition-[scale] duration-500 ease-spring active:scale-97">
      <div className="flex h-full flex-col overflow-hidden rounded-b-card bg-paper" style={TAG}>
        <p className="px-4 pt-9 pb-2.5 text-center font-semibold" style={kindLook(l.kind)}>{LISTING_KINDS[l.kind]}</p>
        {l.photo && (
          // eslint-disable-next-line @next/next/no-img-element -- opens only for signed-in people, so the picture service can't fetch it
          <img src={`/api/photos/${l.photo}`} alt={l.photo_alt} width={l.photo_w!} height={l.photo_h!} loading="lazy" className="aspect-4/3 w-full object-cover" />
        )}
        <div className="flex flex-1 flex-col p-4">
          <h3 className="line-clamp-3 wrap-anywhere"><Link href={`/pass-on/${l.id}`} className="after:absolute after:inset-0">{l.title}</Link></h3>
          {l.price !== null && <p className="mt-1 font-semibold">{rupees(l.price)}</p>}
          <p className="hint mt-auto pt-2 wrap-anywhere">{l.place && <span className="line-clamp-2">{l.place}</span>}{posted(l)}</p>
        </div>
      </div>
    </article>
  );
}
