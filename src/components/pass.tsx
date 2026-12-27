"use client";
import { useEffect, useRef } from "react";
import { sculpture } from "@/lib/posters";

// Boxes for up to three collected sculptures, in percent of the pass: left, top, width, height.
const SPOTS = [[[14, 9, 72, 60]], [[2, 8, 64, 56], [42, 24, 64, 50]], [[4, 8, 52, 46], [46, 9, 58, 50], [24, 33, 54, 42]]];

/** A person's campus pass. It tilts with the pointer or the phone, and the foil catches the light. Clubs you join add their sculpture. */
export function CampusPass({ name, line, status, clubs }: { name: string; line: string; status: string; clubs: { name: string; texture: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current!;
    const set = (x: number, y: number) => { el.style.setProperty("--x", x.toFixed(3)); el.style.setProperty("--y", y.toFixed(3)); };
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2); };
    const leave = () => set(0, 0);
    const lean = (e: DeviceOrientationEvent) => { if (e.gamma !== null && e.beta !== null) set(Math.max(-1, Math.min(1, e.gamma / 30)), Math.max(-1, Math.min(1, (e.beta - 45) / 30))); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave); addEventListener("deviceorientation", lean);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); removeEventListener("deviceorientation", lean); };
  }, []);
  const shown = clubs.slice(0, 3), spots = SPOTS[shown.length - 1] ?? [];
  return (
    <div ref={ref} className="@container mx-auto w-full max-w-88 [perspective:900px]">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[10cqw] bg-[#14161d] text-white shadow-[0_2rem_3.5rem_-1rem_rgb(10_14_30/.55)] transition-transform duration-300 ease-out [corner-shape:squircle]"
        style={{ transform: "rotateX(calc(var(--y, 0) * -7deg)) rotateY(calc(var(--x, 0) * 9deg))" }}>
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(90%_70%_at_50%_36%,#3a4056,#14161d_78%)]" />
        <div aria-hidden className="absolute inset-0 opacity-45 mix-blend-color-dodge transition-[background-position] duration-300 ease-out"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #ff5f7a 0%, #ffd36b 7%, #6bffb8 14%, #6bc5ff 21%, #b77bff 28%, #ff5f7a 35%)", backgroundSize: "300% 300%", backgroundPosition: "calc(50% + var(--x, 0) * 34%) calc(50% + var(--y, 0) * 34%)", maskImage: "linear-gradient(115deg, transparent 18%, #000 42%, #000 50%, transparent 78%)" }} />
        {shown.map((c, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- decorative, already sized for the pass
          <img key={c.name} src={sculpture(c.texture)} alt="" className="absolute object-contain drop-shadow-2xl transition-transform duration-300 ease-out"
            style={{ transform: `translate(calc(var(--x, 0) * ${10 + i * 5}px), calc(var(--y, 0) * ${10 + i * 5}px))`, left: `${spots[i][0]}%`, top: `${spots[i][1]}%`, width: `${spots[i][2]}%`, height: `${spots[i][3]}%` }} />
        ))}
        {!shown.length && <div className="absolute inset-x-[10%] top-[20%] grid place-items-center gap-[4cqw] text-center">
          <span aria-hidden className="size-[32cqw] rounded-full border-2 border-dashed border-white/40" /><p className="max-w-[20ch] text-[max(.8125rem,4.3cqw)]/[1.3] text-white/80">Join a club and its sculpture appears here.</p></div>}
        <div aria-hidden className="absolute inset-0 transition-[background] duration-300" style={{ background: "radial-gradient(60% 45% at calc(50% + var(--x, 0) * 45%) calc(22% + var(--y, 0) * 45%), rgb(255 255 255 / .2), transparent)" }} />
        <div className="absolute inset-0 flex flex-col justify-between p-[7cqw]">
          <div className="flex items-start justify-between gap-3"><b className="display text-[5cqw] whitespace-nowrap tracking-tight">Student Connect</b><span className="text-[max(.8125rem,4.3cqw)] font-medium text-white/85">{status}</span></div>
          <div><p className="display text-[9.4cqw]/[1.05] font-bold tracking-[-.025em] wrap-anywhere">{name}</p><p className="mt-1.5 text-[max(.875rem,4.8cqw)] text-white/85">{line}</p></div>
        </div>
      </div>
    </div>
  );
}
