"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Moves its content a few pixels with the mouse, so floating objects have depth. Does nothing on touch or with reduced motion. */
export function Drift({ pull, className, children }: { pull: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const move = (e: PointerEvent) => { ref.current!.style.translate = `${(0.5 - e.clientX / innerWidth) * pull * 2}px ${(0.5 - e.clientY / innerHeight) * pull * 2}px`; };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, [pull]);
  return <div ref={ref} aria-hidden className={`transition-[translate] duration-700 ease-out ${className}`}>{children}</div>;
}
