// A person's initials on a colour that always stays the same for them.
const HUES = [12, 38, 84, 152, 188, 222, 262, 312, 342];
export const hueOf = (id: number) => HUES[id % HUES.length];
export function Avatar({ id, name, size = 44 }: { id: number; name: string; size?: number }) {
  const hue = hueOf(id), letters = name.split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return (
    <span aria-hidden className="display grid shrink-0 place-items-center rounded-full font-bold tracking-tight text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(150deg, oklch(.6 .17 ${hue}), oklch(.47 .16 ${hue + 18}))` }}>{letters}</span>
  );
}
