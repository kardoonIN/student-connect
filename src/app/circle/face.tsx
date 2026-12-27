import { hueOf } from "@/components/avatar";
import type { MomentRow } from "@/lib/circle";

/** One moment as it looks on screen: a photo with its words below, or only words on the person's colour. */
export function Face({ m, by, name }: { m: Pick<MomentRow, "body" | "photo" | "photo_alt">; by: number; name: string }) {
  const hue = hueOf(by);
  return m.photo ? (
    <figure className="flex h-full flex-col bg-black text-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image would keep a copy that outlives the moment */}
      <img src={`/api/moments/${m.photo}`} alt={m.photo_alt || `Photo from ${name}`} draggable={false} className="min-h-0 flex-1 object-contain" />
      {m.body && <figcaption className="max-h-[35%] overflow-y-auto p-5 text-lg/6 whitespace-pre-line wrap-anywhere">{m.body}</figcaption>}
    </figure>
  ) : (
    <div className="grid h-full overflow-y-auto p-7 text-white md:p-12" style={{ background: `linear-gradient(160deg, oklch(.5 .16 ${hue}), oklch(.34 .13 ${hue + 24}))` }}>
      <p className={`display m-auto w-full font-bold tracking-[-.025em] whitespace-pre-line wrap-anywhere ${m.body.length > 110 ? "text-2xl/8" : "text-4xl/11 md:text-5xl/14"}`}>{m.body}</p>
    </div>
  );
}
