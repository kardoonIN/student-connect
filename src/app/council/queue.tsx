"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ActionForm } from "@/components/form";
import type { Result } from "@/lib/act";

const Say = createContext<(text: string) => void>(() => {});

/** A decided item leaves the list, and its message would go with it. This keeps the last message in view above the list. */
export function Queue({ children }: { children: ReactNode }) {
  const [done, setDone] = useState<{ text: string } | null>(null);
  const ref = useRef<HTMLParagraphElement>(null);
  // The button that was pressed is gone, so keyboard users continue from here.
  useEffect(() => { if (done) ref.current?.focus({ preventScroll: true }); }, [done]);
  return (
    <Say value={text => setDone({ text })}>
      <p ref={ref} role="status" tabIndex={-1} className={done ? "sticky top-18 z-20 md:top-24 mb-5 rounded-full bg-good/15 px-5 py-3 font-semibold text-good backdrop-blur-xl md:top-26" : "sr-only"}>{done?.text}</p>
      {children}
    </Say>
  );
}

/** `edits` is the version of an event that this page shows, so nobody approves words they have not seen. */
export function Do({ action, id, edits, className, children }: { action: (prev: Result, form: FormData) => Promise<Result>; id: number; edits?: number; className?: string; children: ReactNode }) {
  const say = useContext(Say);
  return (
    <ActionForm quiet className={className} action={async (prev, form) => { const r = await action(prev, form); if (r?.ok) say(r.ok); return r; }}>
      <input type="hidden" name="id" value={id} />{edits !== undefined && <input type="hidden" name="edits" value={edits} />}{children}
    </ActionForm>
  );
}
