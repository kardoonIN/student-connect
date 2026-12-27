import type { Metadata } from "next";
import Link from "next/link";
import { NoAccess, Page } from "@/components/ui";
import { AUDIENCES } from "@/lib/audience";
import { requireViewer } from "@/lib/auth";
import { circlePeople } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { isVerified } from "@/lib/permissions";
import { MAX_PHOTO } from "@/lib/photos";
import { MomentForm } from "./moment-form";

export const metadata: Metadata = { title: "Share a moment" };

export default async function NewMoment() {
  const v = await requireViewer();
  if (!isVerified(v)) return <NoAccess>The council has to confirm your account before you can share something.</NoAccess>;
  const { circle, connections, everyone } = AUDIENCES;
  return (
    <Page title="Share a moment" intro="It disappears after 24 hours.">
      <MomentForm audiences={{ circle, connections, everyone }} maxBytes={MAX_PHOTO} />
      {!circlePeople(getDb(), v).length && <p className="hint mt-4 px-1">Your close circle is empty, so nobody else would see something you share there. <Link className="link" href="/circle">Add someone</Link></p>}
    </Page>
  );
}
