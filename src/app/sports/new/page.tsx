import type { Metadata } from "next";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { festNames } from "@/lib/fests";
import { canRunMatches } from "@/lib/permissions";
import { MatchForm } from "../match-form";

export const metadata: Metadata = { title: "Add a match" };

export default async function NewMatch({ searchParams }: PageProps<"/sports/new">) {
  const v = await requireViewer(), fests = festNames(getDb()), want = (await searchParams).fest;
  if (!canRunMatches(v)) return <NoAccess>The sports side of the student council adds matches. Tell them if one is missing.</NoAccess>;
  return <Page title="Add a match"><div className="card p-5 md:p-8"><MatchForm fests={fests} fest={fests.find(f => f.slug === want)?.slug} /></div></Page>;
}
