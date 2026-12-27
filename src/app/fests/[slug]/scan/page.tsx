import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveRefresh } from "@/app/sports/live";
import { Scanner } from "@/app/pass/checker";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { festBySlug } from "@/lib/fests";
import { plural } from "@/lib/format";
import { checksFest, festPassCount } from "@/lib/passes";

export const metadata: Metadata = { title: "Check fest passes" };

export default async function ScanFest({ params }: PageProps<"/fests/[slug]/scan">) {
  const v = await requireViewer(), db = getDb(), f = festBySlug(db, (await params).slug);
  if (!f) notFound();
  if (!checksFest(db, v, f)) return <NoAccess>Only the team of this fest can check its passes.</NoAccess>;
  const { taken, used } = festPassCount(db, v, f);
  return (
    <Page mark={f} title="Check passes" intro={<><Link className="link" href={`/fests/${f.slug}`}>{f.name}</Link><span className="block">{used} of {plural(taken, "pass", "passes")} checked</span></>}>
      <LiveRefresh /><Scanner at={`fest:${f.id}`} />
    </Page>
  );
}
