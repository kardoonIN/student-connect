"use client";
import { useEffect } from "react";
import { Empty, Page } from "@/components/ui";

export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <Page title="This page did not load"><Empty action={<button className="btn" onClick={() => retry()}>Try again</button>}>Your data is safe. Check your connection and try again.</Empty></Page>;
}
