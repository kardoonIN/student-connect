"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const SEEN = "sc-welcome";

/** The first time the installed app opens on a device. It never comes back, also not for another person on the same phone, and it never covers signing in. */
export function AppWelcome() {
  const box = useRef<HTMLDialogElement>(null), router = useRouter(), path = usePathname();
  useEffect(() => {
    // Without storage the app could not remember the answer, so it does not ask.
    try {
      if (path !== "/" || !matchMedia("(display-mode: standalone)").matches || localStorage.getItem(SEEN)) return;
      localStorage.setItem(SEEN, "1");
    } catch { return; }
    box.current?.showModal();
  }, [path]);
  const close = () => box.current!.close();
  return (
    <dialog ref={box} aria-labelledby="hello-title" className="ask" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="p-6">
        <h2 id="hello-title" className="text-2xl/7!">Student Connect is on your home screen</h2>
        <p className="mt-2 text-soft">Everything you did in the browser is here too.</p>
        <div className="mt-6 grid gap-2.5">
          <button type="button" className="btn min-h-13" onClick={() => { close(); router.push("/explore"); }}>Explore features</button>
          <button type="button" className="btn btn-line min-h-13" onClick={close}>Continue</button>
        </div>
      </div>
    </dialog>
  );
}
