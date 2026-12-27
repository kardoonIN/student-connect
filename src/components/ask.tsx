"use client";
import { useEffect, useRef, useState } from "react";

type Question = { text: string; yes: string; danger: boolean };
type Asked = Question & { done: (sure: boolean) => void };

/** Asks "are you sure?" in the app's own sheet. The answer is false when the person closes it in any way. */
export const ask = (q: Question) => new Promise<boolean>(done => dispatchEvent(new CustomEvent<Asked>("ask", { detail: { ...q, done } })));

/** The sheet itself. Lives once in the layout. */
export function Asker() {
  const [q, setQ] = useState<Asked | null>(null), box = useRef<HTMLDialogElement>(null), back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const show = (e: Event) => setQ((e as CustomEvent<Asked>).detail);
    addEventListener("ask", show);
    return () => removeEventListener("ask", show);
  }, []);
  // The safe answer has the focus, so a quick Enter never deletes anything.
  useEffect(() => { if (q) { const d = box.current!; d.returnValue = ""; d.showModal(); back.current!.focus(); } }, [q]);
  const cut = q ? q.text.indexOf("?") + 1 || q.text.length : 0, more = q?.text.slice(cut).trim();
  return (
    <dialog ref={box} role="alertdialog" aria-labelledby="ask-title" aria-describedby={more ? "ask-more" : undefined} className="ask"
      onClose={() => q?.done(box.current!.returnValue === "yes")} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      {q && <div className="p-6">
        <h2 id="ask-title" className="text-2xl/7! wrap-anywhere">{q.text.slice(0, cut)}</h2>
        {more && <p id="ask-more" className="mt-2 text-soft wrap-anywhere">{more}</p>}
        <div className="mt-6 grid gap-2.5">
          <button type="button" className={`btn min-h-13 ${q.danger ? "bg-alert! text-canvas!" : ""}`} onClick={() => box.current!.close("yes")}>{q.yes}</button>
          <button ref={back} type="button" className="btn btn-line min-h-13" onClick={() => box.current!.close()}>Go back</button>
        </div>
      </div>}
    </dialog>
  );
}
