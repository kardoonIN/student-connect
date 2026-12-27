import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import { PlanPage } from "../plan-page";

export async function generateMetadata({ params }: PageProps<"/journeys/[id]">): Promise<Metadata> {
  return { title: getPlan(getDb(), await getViewer(), Number((await params).id), "journey")?.title ?? "Journey" };
}
export default async function Journey({ params }: PageProps<"/journeys/[id]">) {
  return <PlanPage kind="journey" id={Number((await params).id)} />;
}
