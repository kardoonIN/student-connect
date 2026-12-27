import type { Metadata } from "next";
import { PlanPage } from "@/app/journeys/plan-page";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPlan } from "@/lib/plans";

export async function generateMetadata({ params }: PageProps<"/outings/[id]">): Promise<Metadata> {
  return { title: getPlan(getDb(), await getViewer(), Number((await params).id), "outing")?.title ?? "Outing" };
}
export default async function Outing({ params }: PageProps<"/outings/[id]">) {
  return <PlanPage kind="outing" id={Number((await params).id)} />;
}
