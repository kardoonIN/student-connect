import type { Metadata } from "next";
import Link from "next/link";
import { Timeline } from "@/components/timeline";
import { Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { timeline } from "@/lib/timeline";

export const metadata: Metadata = { title: "Class notices" };

export default async function ClassUpdates({ searchParams }: PageProps<"/class/updates">) {
  const v = await requireViewer(), { before } = await searchParams, from = typeof before === "string" ? before : undefined;
  return (
    <Page title="Class notices" intro={<Link className="link" href="/class">My class</Link>}>
      <Timeline page={timeline(getDb(), v, "class", { before: from })} href="/class/updates" first={!from} empty="No notices for your class this session. They come from your class representative." />
    </Page>
  );
}
