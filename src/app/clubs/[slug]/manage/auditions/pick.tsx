"use client";
import { useRef, useState, type ReactNode } from "react";
import { ActionForm, Submit } from "@/components/form";
import { people } from "./actions";

const Q = 'input[name="ids"]';
/** A list where the team ticks people and does one thing for all of them. The bar appears with the first tick. */
export function PickPeople({ rounds, children }: { rounds: { n: number; name: string }[]; children: ReactNode }) {
  const [n, setN] = useState(0), [ask, setAsk] = useState<"" | "invite" | "decide">(""), list = useRef<HTMLDivElement>(null);
  const boxes = () => [...(list.current?.querySelectorAll<HTMLInputElement>(Q) ?? [])];
  const count = () => { const c = boxes().filter(b => b.checked).length; setN(c); if (!c) setAsk(""); };
  const all = (on: boolean) => { for (const b of boxes()) b.checked = on; count(); };
  return (
    <ActionForm action={async (prev, form) => { const r = await people(prev, form); if (r?.ok) all(false); return r; }}>
      <div ref={list} onChange={count}>{children}</div>
      {n > 0 ? (
        <div className="glass sticky bottom-24 z-20 mt-4 rounded-card p-3.5 [animation:rise_.4s_var(--ease-out)] md:bottom-5">
          <div className="flex items-center justify-between gap-3 px-1"><b>{n} chosen</b><span className="flex gap-4"><button type="button" className="link min-h-11" onClick={() => all(true)}>All</button><button type="button" className="link min-h-11" onClick={() => all(false)}>None</button></span></div>
          {!ask ? (
            <div className="mt-1 grid grid-cols-2 gap-2"><button type="button" className="btn" onClick={() => setAsk("invite")}>Invite</button><button type="button" className="btn btn-line" onClick={() => setAsk("decide")}>Decide</button></div>
          ) : (
            <div className="mt-1 grid gap-3">
              <textarea name="note" maxLength={500} rows={2} className="input min-h-20" aria-label="A note for them, optional" placeholder={ask === "invite" ? "A note for them (optional)" : "A few kind words with the result (optional)"} />
              <div className="flex flex-wrap gap-2">
                {ask === "invite" ? rounds.map(r => <Submit key={r.n} name="do" value={`invite:${r.n}`} className="btn-small" confirm={`Invite ${n} to ${r.name}? They are told now.`}>{r.name}</Submit>)
                  : <><Submit name="do" value="decide:selected" className="btn-small">Selected</Submit><Submit name="do" value="decide:waitlisted" className="btn-line btn-small">Waiting list</Submit><Submit name="do" value="decide:not_selected" className="btn-line btn-small">Not selected</Submit><Submit name="do" value="decide:" className="btn-line btn-small">Clear</Submit></>}
                <button type="button" className="link min-h-11 px-2" onClick={() => setAsk("")}>Back</button>
              </div>
              {ask === "decide" && <p className="hint px-1">Nobody is told yet. You send all results together.</p>}
            </div>
          )}
        </div>
      ) : null}
    </ActionForm>
  );
}
