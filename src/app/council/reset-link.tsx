"use client";
import { useActionState, useState } from "react";
import { Submit } from "@/components/form";
import { makeReset } from "./actions";

/** Makes a one-time password link and shows it once, ready to copy. */
export function ResetLink({ id, name }: { id: number; name: string }) {
  const [state, run, pending] = useActionState(makeReset, null), [copied, setCopied] = useState(false);
  const link = state?.ok && location.origin + state.ok;
  return (
    <form action={run} className={link ? "basis-full" : ""}>
      <input type="hidden" name="id" value={id} />
      {link ? (
        <div role="status" className="grid gap-3 rounded-inner bg-wash p-4">
          <p><b>One-time link for {name}.</b> Give it only to them. It works once, for 24 hours, and is shown only now.</p>
          <p className="rounded-xl bg-paper px-3 py-2 text-[.9375rem] break-all">{link}</p>
          <button type="button" className="btn btn-small justify-self-start" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "Copied" : "Copy link"}</button>
        </div>
      ) : <Submit className="btn-line btn-small" disabled={pending} confirm={`Have you checked that this is really ${name}, for example with their college ID?`}>New password link</Submit>}
      {state?.error && <p role="status" className="mt-2 font-semibold text-alert">{state.error}</p>}
    </form>
  );
}
