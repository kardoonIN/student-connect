import type { CSSProperties, ReactNode } from "react";
import { Sculpture } from "@/components/club";
import { Spin } from "@/components/spin";
import type { Fest } from "@/lib/db";
import { festDates, festState } from "@/lib/fests";
import { daysTo } from "@/lib/format";
import { palette, sculpture, studio } from "@/lib/posters";

/** The fest's own stage. When it has dates, the days left stand as tall as its sculpture. Buttons inside take its colours. */
export function FestHeader({ fest, children }: { fest: Fest; children: ReactNode }) {
  const p = palette(fest.palette), state = festState(fest), left = state === "coming" ? daysTo(fest.starts_on!) : 0;
  // The name fills the width. A long word gets smaller letters.
  const longest = Math.max(...fest.name.split(/\s+/).map(w => w.length));
  const style = {
    ...studio(fest.palette), color: p.fg, "--phone": `min(${(158 / Math.max(longest, 5)).toFixed(1)}vw, 6.5rem)`, "--wide": `min(${(100 / Math.max(longest, 5)).toFixed(1)}vw, 10rem)`,
    "--ink": p.fg, "--paper": p.bg, "--soft": p.fg, "--good": p.fg, "--alert": p.fg, "--marker": p.fg, "--on-marker": p.bg,
  } as CSSProperties;
  return (
    <header style={style} className={`relative flex flex-col overflow-hidden pt-18 pb-14 ${state === "on" ? "min-h-0" : "min-h-[86svh]"} md:pt-28 ${state === "on" ? "md:min-h-[30rem]" : "md:min-h-[92svh]"}`}>
      <div className="gutter relative"><h1 className="text-(length:--phone)/[.94]! font-bold tracking-[-.015em]! wrap-anywhere md:text-(length:--wide)/[.9]!">{fest.name}</h1></div>
      <div className={`gutter relative flex flex-1 items-center ${state === "on" ? "min-h-48 md:min-h-56" : ""}`}>
        {left > 0 && <p className="pointer-events-none relative z-10"><span className="display block text-[min(42vw,11rem)]/[.8] font-bold tracking-[-.025em] tabular-nums md:text-[17rem]/[.8]">{left}</span><span className="display mt-3 block text-2xl font-bold">{left === 1 ? "day to go" : "days to go"}</span></p>}
        {state === "on" && <p className="display pointer-events-none relative z-10 text-[2rem]/[1] font-bold">{fest.ends_on && fest.ends_on !== fest.starts_on ? <>Day {1 - daysTo(fest.starts_on!)}<br />of {daysTo(fest.ends_on, fest.starts_on!) + 1}</> : "Today"}</p>}
        <div className={state === "none" ? "mx-auto size-[min(88vw,46svh)] md:size-[min(44vw,54svh)]" : state === "on" ? "absolute -right-6 size-52 md:-top-28 md:right-12 md:size-72" : "absolute -right-[22vw] size-[min(92vw,46svh)] md:right-6 md:size-[min(44vw,56svh)]"}>
          <Spin sheet={sculpture(fest.texture, "-spin")} label={`${fest.name}'s sculpture. Drag to spin it.`} className="size-full">
            <Sculpture club={fest} eager className="size-full object-contain" sizes="(min-width: 768px) 44vw, 92vw" />
          </Spin>
        </div>
      </div>
      <div className="gutter relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <p className="max-w-[36ch] text-lg/6 md:text-xl/7"><b className="block">{festDates(fest) ?? "Dates to be announced"}</b>{fest.tagline}</p>
        <div className="flex flex-wrap items-start gap-2.5">{children}</div>
      </div>
    </header>
  );
}
