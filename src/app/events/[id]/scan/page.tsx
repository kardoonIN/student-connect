import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Scanner } from "@/app/pass/checker";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkIn, getEvent } from "@/lib/events";
import { clock, longDate, nowIST } from "@/lib/format";
import { checksEvent } from "@/lib/passes";

export const metadata: Metadata = { title: "Check passes" };

export default async function ScanEvent({ params }: PageProps<"/events/[id]/scan">) {
  const v = await requireViewer(), db = getDb(), id = Number((await params).id), e = Number.isInteger(id) ? getEvent(db, id, null) : undefined;
  if (!e) notFound();
  if (!checksEvent(db, v, e)) return <NoAccess>Only the team of this event can check its passes.</NoAccess>;
  const { open, opens } = checkIn(e);
  return (
    <Page title="Check passes" intro={<Link className="link" href={`/events/${e.id}`}>{e.title}</Link>}>
      {!open && <p className="card mb-4 p-5 font-medium">{e.status === "approved" && nowIST() < opens ? `Nobody can be let in before ${longDate(opens)}, ${clock(opens)}. You can try the camera now.` : "Passes for this event can't be checked any more."}</p>}
      <Scanner at={`event:${e.id}`} />
    </Page>
  );
}
