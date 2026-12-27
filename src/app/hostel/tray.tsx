import type { ReactNode } from "react";

/** A steel mess tray: one pressed compartment for each dish. The cells share the width, whatever the number of dishes. */
export function Tray({ dishes, children }: { dishes: string[]; children?: ReactNode }) {
  return (
    <div className="rounded-[2.25rem] bg-[light-dark(#d3d8e0,#343a46)] p-3 shadow-[inset_0_1px_0_light-dark(#fff,#5a6272),inset_0_-3px_0_light-dark(#b4bbc7,#1f232b)] [corner-shape:squircle] md:p-4">
      <ul className="flex flex-wrap gap-2.5 md:gap-3">{dishes.map(d => (
        <li key={d} className="display grid min-h-24 min-w-[30%] grow basis-[30%] place-content-center rounded-[1.5rem] bg-[light-dark(#e6e9ee,#262b34)] px-3 py-4 text-center text-lg/6 font-bold tracking-tight wrap-anywhere shadow-[inset_0_4px_7px_light-dark(#aab2bf,#12151a),inset_0_-1px_0_light-dark(#fff,#454c5a)] [corner-shape:squircle] md:min-h-32 md:text-xl">{d}</li>
      ))}</ul>
      {children}
    </div>
  );
}
