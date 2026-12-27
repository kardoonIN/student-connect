import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Timeline } from "@/components/timeline";
import { Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { clubBySlug } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { canPostUpdate } from "@/lib/permissions";
import { timeline } from "@/lib/timeline";

export const metadata: Metadata = { title: "Everything from a club" };

export default async function ClubUpdates({ params, searchParams }: PageProps<"/clubs/[slug]/updates">) {
  const db = getDb(), v = await getViewer(), club = clubBySlug(db, (await params).slug), { before } = await searchParams, from = typeof before === "string" ? before : undefined;
  if (!club || club.status !== "active") notFound();
  return (
    <Page mark={club} title="Updates and notices" intro={<Link className="link" href={`/clubs/${club.slug}`}>{club.name}</Link>} action={canPostUpdate(v, club.id) && <Link className="btn" href={`/updates/new?club=${club.slug}`}>Post an update</Link>}>
      <Timeline page={timeline(db, v, { club: club.id }, { before: from })} href={`/clubs/${club.slug}/updates`} first={!from} empty={`${club.name} has not posted anything yet.`} />
    </Page>
  );
}
