import type { Metadata } from "next";
import { ClubSwatch } from "@/components/club";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { clubBySlug } from "@/lib/clubs";
import { getDb } from "@/lib/db";
import { postingAs } from "@/lib/events";
import { MAX_PHOTO } from "@/lib/photos";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Post an update" };

export default async function NewUpdate({ searchParams }: PageProps<"/updates/new">) {
  const v = await requireViewer(), db = getDb(), { club: wanted } = await searchParams;
  const mine = postingAs(db, v, "posts"), pick = wanted ? mine.find(c => c.slug === wanted) : mine[0];
  if (!pick) return <NoAccess>Only a club&apos;s own team can post its updates.</NoAccess>;
  return (
    <Page title="Post an update" intro={<span className="flex items-center gap-2.5"><ClubSwatch club={clubBySlug(db, pick.slug)!} size={36} />As {pick.name}</span>}>
      <PostForm club={pick.slug} name={pick.name} maxBytes={MAX_PHOTO} leave />
    </Page>
  );
}
