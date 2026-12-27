import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { clubBySlug } from "@/lib/clubs";
import { getDb } from "@/lib/db";

/** The club and the person, for every page of the club's desk. Each page still checks its own permission. */
export async function desk(params: Promise<{ slug: string }>) {
  const { slug } = await params, v = await requireViewer(), db = getDb(), club = clubBySlug(db, slug);
  if (!club || club.status !== "active") notFound();
  return { slug, v, db, club };
}
