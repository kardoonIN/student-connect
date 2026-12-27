import type { CSSProperties, ReactNode } from "react";
import { Sculpture } from "@/components/club";
import { Spin } from "@/components/spin";
import type { Club } from "@/lib/db";
import { longDate } from "@/lib/format";
import { palette, sculpture, studio } from "@/lib/posters";

/** The club's stage: its name just behind the top of its sculpture, which people can spin. Buttons inside take the club's colours. */
export function ClubHeader({ club, closes, tagline, children }: { club: Club; closes?: string; tagline: ReactNode; children: ReactNode }) {
  const p = palette(club.palette);
  // The name fills the width. A long word gets smaller letters.
  const longest = Math.max(...club.name.split(/\s+/).map(w => w.length)), whole = club.name.length;
  const style = {
    ...studio(club.palette), color: p.fg, "--phone": `min(${(158 / Math.max(longest, 4)).toFixed(1)}vw, 7.5rem)`, "--wide": `min(${(150 / Math.max(whole, 5)).toFixed(1)}vw, 27svh, 17rem)`,
    "--ink": p.fg, "--paper": p.bg, "--soft": p.fg, "--good": p.fg, "--alert": p.fg, "--marker": p.fg, "--on-marker": p.bg,
  } as CSSProperties;
  return (
    <header style={style} className="relative flex min-h-[86svh] flex-col overflow-hidden pt-16 pb-14 md:min-h-[92svh] md:pt-24">
      <div className="relative flex flex-1 flex-col items-center">
        <h1 className="display px-3 text-center text-(length:--phone)/[.94] font-bold tracking-[-.015em] md:text-(length:--wide)/[.86]">{club.name}</h1>
        <Spin sheet={sculpture(club.texture, "-spin")} label={`${club.name} in 3D. Drag to spin it.`} className="-mt-[min(4vw,1.75rem)] size-[min(94vw,50svh)] md:-mt-[calc(var(--wide)*.2)] md:size-[min(46vw,56svh)]">
          <Sculpture club={club} morph eager className="size-full object-contain" sizes="(min-width: 768px) 44vw, 92vw" />
        </Spin>
      </div>
      <div className="gutter relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <p className="max-w-[36ch] text-lg/6 md:text-xl/7">{closes && <b className="block">Auditions open till {longDate(closes)}</b>}{tagline}</p>
        <div className="flex flex-wrap items-start gap-2.5">{children}</div>
      </div>
    </header>
  );
}
