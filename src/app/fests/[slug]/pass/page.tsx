import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TicketPass } from "@/components/ticket-pass";
import { Empty, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { festBySlug, festDates } from "@/lib/fests";
import { whoLine } from "@/lib/format";
import { festPass } from "@/lib/passes";

export const metadata: Metadata = { title: "My fest pass" };

export default async function MyFestPass({ params }: PageProps<"/fests/[slug]/pass">) {
  const { slug } = await params, v = await getViewer(), db = getDb(), f = festBySlug(db, slug);
  if (!f) notFound();
  if (!v) redirect(`/signin?next=/fests/${f.slug}/pass`);
  const pass = festPass(db, v, f.id);
  if (!pass) return <Page mark={f} title="My fest pass"><Empty action={<Link href={`/fests/${f.slug}`} className="btn">Open {f.name}</Link>}>You have no pass for {f.name} yet.</Empty></Page>;
  return (
    <TicketPass pass={pass} title={f.name} line={festDates(f) ?? "Dates to be announced"} name={v.user.name} who={whoLine(v.user)} look={f}>
      <Link href={`/fests/${f.slug}`} className="btn btn-line">About the fest</Link>
    </TicketPass>
  );
}
