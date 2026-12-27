import { LOGOS } from "../college/college";

// Every club has a look: a studio colour and a 3D sculpture in its own material.
// Coordinators choose from these lists, so names always stay readable. Sculptures are rendered by scripts/sculptures.
export const PALETTES: Record<string, { label: string; bg: string; fg: string }> = {
  gulal: { label: "Gulal pink", bg: "#c81e5b", fg: "#ffffff" },
  marigold: { label: "Marigold", bg: "#f7b21b", fg: "#2a1500" },
  peacock: { label: "Peacock", bg: "#0a6a72", fg: "#ffffff" },
  neel: { label: "Neel blue", bg: "#2440a8", fg: "#ffffff" },
  mehndi: { label: "Mehndi green", bg: "#4d5e17", fg: "#ffffff" },
  brick: { label: "Brick red", bg: "#ad3519", fg: "#ffffff" },
  jamun: { label: "Jamun", bg: "#581c4c", fg: "#ffffff" },
  sky: { label: "Sky", bg: "#9fd6f1", fg: "#08243a" },
  mint: { label: "Mint", bg: "#abe2c2", fg: "#0a2e1d" },
  lemon: { label: "Lemon", bg: "#f5e24d", fg: "#272200" },
  rose: { label: "Rose", bg: "#f8bcb6", fg: "#3b0d0a" },
  chalk: { label: "Blackboard", bg: "#24343d", fg: "#ffffff" },
};

export const TEXTURES: Record<string, string> = {
  arches: "Arches", bolt: "Lightning", book: "Open book", bridge: "Bridge", brush: "Paint drops", bursts: "Star", checks: "Blocks", circuit: "Metal core", dots: "Bubbles", flask: "Flask", gears: "Gears",
  lanes: "Stadium", lens: "Camera", masks: "Stage masks", megaphone: "Megaphone", petals: "Lotus", rays: "Gold burst", scribble: "Knot", sequins: "Sequins", strings: "Rings",
  tread: "Tyre", triangles: "Pyramid", vinyl: "Vinyl record", waves: "Waves", zigzag: "Chrome folds",
};

/** The looks a club may choose: every sculpture, and its own logo when we have it. */
export const looksFor = (slug?: string): Record<string, string> => (slug && Object.hasOwn(LOGOS, slug) ? { [`logo-${slug}`]: "Official logo", ...TEXTURES } : TEXTURES);

export const palette = (id: string) => PALETTES[id] ?? PALETTES.chalk;

/** Address of a sculpture picture: the large one, the small one, or the sheet of 36 turns used for spinning. */
export const sculpture = (texture: string, kind: "" | "-s" | "-spin" = "") => `/3d/${Object.hasOwn(TEXTURES, texture) || (texture.startsWith("logo-") && Object.hasOwn(LOGOS, texture.slice(5))) ? texture : "dots"}${kind}.webp`;

/** The studio backdrop behind a sculpture: its colour, lit from the upper left. */
export const studio = (paletteId: string) => {
  const { bg, fg } = palette(paletteId);
  // A light colour turns muddy when it is darkened as much as a deep one.
  const [lit, shade] = fg === "#ffffff" ? [86, 86] : [70, 95];
  return { backgroundColor: bg, backgroundImage: `radial-gradient(130% 100% at 20% 0%, color-mix(in oklab, ${bg} ${lit}%, white) 0%, ${bg} 50%, color-mix(in oklab, ${bg} ${shade}%, black) 100%)` };
};
