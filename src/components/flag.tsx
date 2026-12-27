"use client";
import { useState } from "react";
import { flag } from "@/app/flag-action";
import type { FlagKind } from "@/lib/flags";
import { ActionForm, Area, Choice, Submit } from "./form";

const REASONS = ["Ragging or harassment", "Abuse or hate", "Fake account or false information", "Spam or scam", "Something else"];

/** "Report" as a small button that opens its form in place. For a person, a team, a plan, a post or a club update. */
export function Flag({ kind, id, label = "Report" }: { kind: FlagKind; id: number; label?: string }) {
  const [reason, setReason] = useState("");
  return (
    <details className="group/flag">
      <summary className="link inline-flex min-h-11 list-none items-center text-[.9375rem] text-soft [&::-webkit-details-marker]:hidden">{label}</summary>
      <ActionForm action={flag} className="mt-2 grid max-w-md gap-4 rounded-inner bg-wash p-4">
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
        <Choice label="What is wrong?" name="reason" value={reason} onChange={e => setReason(e.target.value)} required hint="The student council will see this and your name.">
          <option value="" disabled>Choose a reason</option>{REASONS.map(r => <option key={r}>{r}</option>)}
        </Choice>
        {reason === REASONS[0] && <p className="rounded-inner bg-alert/10 px-4 py-3">For ragging, you can also call the national anti-ragging helpline <a className="link whitespace-nowrap" href="tel:18001805522">1800-180-5522</a> or complain at <a className="link" href="https://www.antiragging.in" target="_blank" rel="noreferrer">antiragging.in</a>.</p>}
        <Area label="Tell us more (optional)" name="detail" maxLength={500} rows={2} />
        <Submit className="sm:justify-self-start">Send report</Submit>
      </ActionForm>
    </details>
  );
}
