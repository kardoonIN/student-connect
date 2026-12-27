import type { Metadata } from "next";
import Link from "next/link";
import { NoticeList } from "@/components/notice-list";
import { Empty, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { visibleNotices } from "@/lib/home";
import { canTakeDown, noticeDesks } from "@/lib/notices";
import { takeDown } from "./actions";

export const metadata: Metadata = { title: "Notices" };

export default async function Notices() {
  const db = getDb(), v = await getViewer(), notices = visibleNotices(db, v, 100);
  return (
    <Page thing="bell" title="Notices" intro={v ? "From the council, your class, your hostel and your clubs." : "Public notices from the student council. Sign in to see the ones for your year and clubs."}
      action={v && noticeDesks(db, v).length > 0 && <Link href="/notices/new" className="btn">Post a notice</Link>}>
      {notices.length ? <NoticeList notices={notices} takeDown={takeDown} removable={notices.filter(n => canTakeDown(v, n)).map(n => n.id)} /> : <Empty>No notices for you right now.</Empty>}
    </Page>
  );
}
