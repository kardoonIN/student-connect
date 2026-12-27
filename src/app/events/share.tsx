"use client";
import { useState } from "react";

/** Opens the phone's own share sheet with this page's address. Where there is none, it copies the address. */
export function Share({ title, className = "btn btn-line" }: { title: string; className?: string }) {
  const [said, setSaid] = useState("");
  const share = async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url); setSaid("Link copied");
    } catch (e) { if ((e as Error).name !== "AbortError") setSaid("Copy the link from the address bar"); }
  };
  return <button type="button" className={className} onClick={share}><span role="status">{said || "Share"}</span></button>;
}
