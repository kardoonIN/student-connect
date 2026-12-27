import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOGOS } from "../college/college";
import { looksFor, PALETTES, sculpture, TEXTURES } from "./posters";
import { CLUB_FACTS } from "./club-facts";

const mix = (hex: string, to: number, amount: number) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount) + to * amount).toString(16).padStart(2, "0")).join("");
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe("club looks", () => {
  it.each(Object.entries(PALETTES))("%s has readable text, also in the darker corner where names sit", (_, p) => {
    expect(contrast(p.fg, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.fg, mix(p.bg, 0, 0.16))).toBeGreaterThanOrEqual(4.5);
  });
  it("every club in the sample data uses a real colour and sculpture", () => {
    for (const [slug, f] of Object.entries(CLUB_FACTS)) { expect(PALETTES).toHaveProperty(f.palette); expect(looksFor(slug)).toHaveProperty(f.texture); }
  });
  it("every sculpture has its three pictures, and an unknown one falls back", () => {
    for (const t of [...Object.keys(TEXTURES), ...Object.keys(LOGOS).map(s => `logo-${s}`)]) for (const k of ["", "-s", "-spin"] as const) expect(existsSync("public" + sculpture(t, k)), t + k).toBe(true);
    expect(sculpture("../secret")).toBe("/3d/dots.webp"); expect(sculpture("logo-../secret")).toBe("/3d/dots.webp");
  });
});

it("text colours are readable in light and dark themes", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const [light, dark] = [...css.matchAll(/:root \{([^}]*)\}/g)].map(m => Object.fromEntries([...m[1].matchAll(/--([\w-]+): (#\w{6})/g)].map(x => [x[1], x[2]])));
  for (const t of [light, { ...light, ...dark }]) {
    for (const ink of ["ink", "soft", "alert", "good"]) for (const bg of ["canvas", "paper", "wash"]) expect(contrast(t[ink], t[bg]), `${ink} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-marker"], t.marker)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-hot"], t.hot)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.field, t.paper), "input border").toBeGreaterThanOrEqual(3);
  }
});
