"use client";
import { useEffect, useRef, useState } from "react";
import { Thing, type ThingName } from "@/components/club";
import { tone } from "@/components/hub";
import { closeWish } from "./actions";

const AROUND: [ThingName, string][] = [["trophy", "top-[6%] left-[-6%] w-32 md:left-[8%] md:w-52"], ["fest", "top-[3%] right-[-7%] w-34 md:right-[9%] md:w-56"],
  ["ticket", "bottom-[22%] left-[-9%] w-30 md:left-[12%] md:w-44"], ["chat", "right-[-8%] bottom-[25%] w-30 md:right-[13%] md:w-44"]];
const PAPER = ["#ff5a7a", "#ffb21a", "#22b573", "#3d7bff", "#9b5cff"];

/** Paper pieces fly out of the cake. Nothing moves for people who asked for less motion. */
function burst(box: HTMLElement | null) {
  if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(14);
  for (let i = 0; i < 26; i++) {
    const bit = box.appendChild(document.createElement("i")), angle = Math.random() * Math.PI * 2, far = 130 + Math.random() * 220;
    bit.style.cssText = `position:absolute;left:50%;top:42%;width:${8 + Math.random() * 8}px;height:${12 + Math.random() * 10}px;border-radius:3px;background:${PAPER[i % PAPER.length]}`;
    const x = Math.cos(angle) * far, y = Math.sin(angle) * far - 90;
    bit.animate([{ transform: "scale(.3)" }, { transform: `translate(${x}px, ${y}px) rotate(${angle * 200}deg)`, opacity: 1, offset: .55 }, { transform: `translate(${x * 1.15}px, ${y + 320}px) rotate(${angle * 420}deg)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 900, easing: "cubic-bezier(.15,.7,.4,1)" }).onfinish = () => bit.remove();
  }
}

/** The app's own birthday wish. Fills the screen on the first visit that day. */
export function BirthdayMoment({ name, show }: { name: string; show: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null), box = useRef<HTMLButtonElement>(null), [done, setDone] = useState(false), open = show && !done;
  useEffect(() => {
    if (!open || dialog.current?.open) return;
    dialog.current?.showModal();
    const t = setTimeout(() => burst(box.current), 500);
    return () => clearTimeout(t);
  }, [open]);
  return open && (
    <dialog ref={dialog} aria-labelledby="birthday" onClose={() => { setDone(true); void closeWish(); }} style={tone("cake")}
      className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden text-ink [animation:bloom_.9s_var(--ease-out)]">
      {AROUND.map(([thing, spot], i) => <div key={thing} aria-hidden className={`absolute ${spot} [animation:bob_5s_ease-in-out_infinite]`} style={{ animationDelay: `${i * -1.3}s` }}><Thing name={thing} small={false} /></div>)}
      <div className="relative grid h-full content-center justify-items-center gap-2 overflow-y-auto p-6 text-center">
        <button ref={box} type="button" aria-label="Tap the cake" onClick={() => burst(box.current)} className="relative w-60 transition-[scale] duration-500 ease-spring active:scale-90 md:w-88"><Thing name="cake" small={false} className="[animation:turn-in_.9s_var(--ease-spring)]" /></button>
        <h2 id="birthday" className="display text-[2.75rem]/[1.02] font-bold tracking-[-.025em] md:text-7xl/[1]">Happy birthday, {name}</h2>
        <p className="mt-2 max-w-[28ch] text-lg">Everyone who built Student Connect wishes you a wonderful year.</p>
        <form method="dialog" className="mt-5"><button className="btn min-h-14 px-10 text-lg">Thank you</button></form>
      </div>
    </dialog>
  );
}
