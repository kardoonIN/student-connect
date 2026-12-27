"use client";
import { useState } from "react";
import { Sculpture } from "@/components/club";
import { looksFor, PALETTES, sculpture, studio } from "@/lib/posters";

const SWATCH = "relative grid aspect-square cursor-pointer place-items-center rounded-full p-1 ring-ink transition-[scale] duration-500 ease-spring active:scale-90 has-checked:ring-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-ink";
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2.5";

/** Choose a club's colour and its logo or sculpture. The preview changes at once. */
export function LookPicker({ name, slug, palette, texture }: { name: string; slug?: string; palette: string; texture: string }) {
  const [p, setP] = useState(palette), [t, setT] = useState(texture);
  const { fg, label } = PALETTES[p], looks = looksFor(slug);
  return (
    <div className="card grid gap-6 p-5 sm:grid-cols-[14rem_1fr]">
      <div aria-hidden className="tile mx-auto aspect-[4/5] w-full max-w-60 sm:max-w-none" style={{ ...studio(p), color: fg }}>
        <div key={t} className="absolute inset-x-0 top-[5%] bottom-[20%] grid place-items-center [animation:turn-in_.6s_var(--ease-spring)]"><Sculpture club={{ palette: p, texture: t }} sizes="16rem" className="size-full object-contain" /></div>
        <span className="display absolute inset-x-4 bottom-3 text-2xl/7 font-bold tracking-tight wrap-anywhere">{name || "Club name"}</span>
      </div>
      <div className="grid content-start gap-6">
        <fieldset className="min-w-0">
          <legend className="label">{slug && looks[`logo-${slug}`] ? "Logo or sculpture" : "Sculpture"}: {looks[t]}</legend>
          <div className={GRID}>
            {Object.entries(looks).map(([id, text]) => (
              <label key={id} className={SWATCH} title={text}>
                <input type="radio" name="texture" value={id} defaultChecked={id === texture} onChange={() => setT(id)} className="sr-only" />
                <span className="sr-only">{text}</span>
                {/* eslint-disable-next-line @next/next/no-img-element -- already the exact small size */}
                <img src={sculpture(id, "-s")} alt="" className="size-full object-contain" />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="label">Colour: {label}</legend>
          <div className={GRID}>
            {Object.entries(PALETTES).map(([id, c]) => (
              <label key={id} className={SWATCH} title={c.label}>
                <input type="radio" name="palette" value={id} defaultChecked={id === palette} onChange={() => setP(id)} className="sr-only" />
                <span className="sr-only">{c.label}</span>
                <span className="size-full rounded-full" style={studio(id)} />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
