"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Asks for fresh scores while a match is live and this page is in front. */
// shortcut: every viewer asks again each 20 seconds, send scores from the server when hundreds watch at once.
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = setInterval(look, 20_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [router]);
  return null;
}
