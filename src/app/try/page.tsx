import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui";
import { Try } from "./try";

export const metadata: Metadata = { title: "Try it", description: "Three small tasks with made-up data. Nothing is saved." };

export default function TryPage() {
  return (
    <Page mark="cap" title="Try it" intro="Three small tasks on a made-up campus. Nothing is saved, and nobody sees it.">
      <Try />
      <div className="mt-10 flex flex-wrap gap-2.5"><Link href="/register" className="btn">Create your account</Link><Link href="/explore" className="btn btn-line">See everything</Link></div>
    </Page>
  );
}
