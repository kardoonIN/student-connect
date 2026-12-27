import type { Metadata } from "next";
import Link from "next/link";
import { Timeline } from "@/components/timeline";
import { Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { timeline } from "@/lib/timeline";

export const metadata: Metadata = { title: "Hostel notices" };

export default async function HostelUpdates({ searchParams }: PageProps<"/hostel/updates">) {
  const v = await requireViewer(), { before } = await searchParams, from = typeof before === "string" ? before : undefined;
  return (
    <Page title="Hostel notices" intro={<Link className="link" href="/hostel">My hostel</Link>}>
      <Timeline page={timeline(getDb(), v, "hostel", { before: from })} href="/hostel/updates" first={!from} empty="No notices from your hostel yet. They open for people the mess secretary has confirmed." />
    </Page>
  );
}
