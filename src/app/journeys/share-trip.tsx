"use client";
import { useState } from "react";

/** Opens the phone's share sheet, or copies the text where there is none. */
export function ShareTrip({ text }: { text: string }) {
  const [said, setSaid] = useState("");
  async function share() {
    setSaid("");
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      setSaid("Copied. Paste it in a message.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setSaid("Your browser did not allow this. Select the text above and copy it.");
    }
  }
  return (
    <>
      <p className="mt-3 rounded-inner bg-wash px-4 py-3 wrap-anywhere select-all">{text}</p>
      <button type="button" className="btn btn-line mt-3 w-full" onClick={share}>Share this text</button>
      <p role="status" className="mt-2 font-semibold empty:hidden">{said}</p>
    </>
  );
}
