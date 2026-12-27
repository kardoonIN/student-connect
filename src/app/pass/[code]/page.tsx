import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, Page } from "@/components/ui";
import { UserError } from "@/lib/act";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { lookUp, ownPass, type Found } from "@/lib/passes";
import { PassResult } from "../checker";

export const metadata: Metadata = { title: "Check a pass" };

/** What a phone's own camera opens from a QR. Opening it never uses the pass up. */
export default async function CheckPass({ params }: PageProps<"/pass/[code]">) {
  const { code } = await params, v = await getViewer(), db = getDb();
  if (!v) redirect(`/signin?next=${encodeURIComponent(`/pass/${code}`)}`);
  const mine = ownPass(db, v, code);
  if (mine) redirect(mine);
  let found: Found | null = null, why = "";
  try { found = lookUp(db, v, code); } catch (e) { if (!(e instanceof UserError)) throw e; why = e.message; }
  return (
    <Page title="Check a pass">
      {found ? <PassResult found={found} /> : <Empty action={<Link href="/events" className="btn btn-line">See events</Link>}>{why}</Empty>}
    </Page>
  );
}
