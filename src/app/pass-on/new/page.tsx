import type { Metadata } from "next";
import Link from "next/link";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { LISTING_DAYS, LISTING_KINDS, type ListingKind } from "@/lib/listings";
import { canPostListing } from "@/lib/permissions";
import { MAX_PHOTO } from "@/lib/photos";
import { ItemForm } from "./item-form";

export const metadata: Metadata = { title: "Post something" };

export default async function NewItem({ searchParams }: PageProps<"/pass-on/new">) {
  const v = await requireViewer(), { kind } = await searchParams;
  if (!canPostListing(v)) return <NoAccess>You can post here after the student council confirms your account.</NoAccess>;
  return (
    <Page title="Post something" intro={`Students with a confirmed account see it for ${LISTING_DAYS} days, or until you mark it as done.`}>
      {v.user.asks_from !== "everyone" && <p className="mb-4 rounded-card bg-marker p-5 text-on-marker">{v.user.asks_from === "nobody" ? "Right now nobody can ask to connect with you, so nobody new can answer your post." : "Right now only people from your branch or clubs can ask to connect with you, so others can't answer your post."} <Link href="/me" className="link">Change this in Me</Link>.</p>}
      <ItemForm start={typeof kind === "string" && Object.hasOwn(LISTING_KINDS, kind) ? kind as ListingKind : "lost"} maxBytes={MAX_PHOTO} />
    </Page>
  );
}
