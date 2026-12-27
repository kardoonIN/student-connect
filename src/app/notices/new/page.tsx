import type { Metadata } from "next";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { noticeDesks } from "@/lib/notices";
import { NoticeForm } from "./notice-form";

export const metadata: Metadata = { title: "Post a notice" };

export default async function NewNotice({ searchParams }: PageProps<"/notices/new">) {
  const desks = noticeDesks(getDb(), await requireViewer()), { club, as } = await searchParams, want = String(as ?? club ?? "");
  if (!desks.length) return <NoAccess>The council, club teams, class representatives and mess secretaries can post notices.</NoAccess>;
  return <Page title="Post a notice"><NoticeForm desks={desks} start={desks.some(d => d.key === want) ? want : desks[0].key} /></Page>;
}
