"use client";
import { useEffect, useRef } from "react";

const TURNS = 36, ACROSS = 6;

/**
 * Turns a still sculpture into one you can spin. The still (children) shows first; the sheet of 36 turns loads after
 * the page is ready. It is skipped on a slow connection, or when the person
 * saves data or prefers less motion.
 */
export function Spin({ sheet, label, children, className = "" }: { sheet: string; label: string; children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = box.current!, c = canvas.current!;
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || (net?.effectiveType && net.effectiveType !== "4g") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true, frame = 0, angle = 0, speed = 0.05, held = false, x0 = 0, last = -1, visible = true;
    const img = new Image();
    const watch = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    img.src = sheet;
    img.decode().then(() => {
      if (!alive) return;
      const s = img.width / ACROSS; c.width = c.height = s;
      const ctx = c.getContext("2d")!;
      const tick = () => {
        frame = requestAnimationFrame(tick);
        if (!visible) return;
        if (!held) { angle += speed; speed += (0.05 - speed) * 0.04; }
        const i = ((Math.floor(angle) % TURNS) + TURNS) % TURNS;
        if (i === last) return;
        last = i;
        ctx.clearRect(0, 0, s, s);
        ctx.drawImage(img, (i % ACROSS) * s, Math.floor(i / ACROSS) * s, s, s, 0, 0, s, s);
        if (el.dataset.live === undefined) el.dataset.live = "";
      };
      watch.observe(el);
      tick();
    }).catch(() => {});
    const down = (e: PointerEvent) => { held = true; x0 = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!held) return; const d = (e.clientX - x0) / 9; x0 = e.clientX; angle += d; speed = d; };
    const up = () => { held = false; };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { alive = false; cancelAnimationFrame(frame); watch.disconnect(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [sheet]);
  return (
    <div ref={box} role="img" aria-label={label} className={`group/spin relative cursor-grab touch-pan-y active:cursor-grabbing ${className}`}>
      <div className="size-full group-data-live/spin:opacity-0">{children}</div>
      <span aria-hidden className="absolute inset-x-[14%] -bottom-[4%] h-[16%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(0_0_0/.3),transparent)]" />
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0 group-data-live/spin:opacity-100" />
    </div>
  );
}
