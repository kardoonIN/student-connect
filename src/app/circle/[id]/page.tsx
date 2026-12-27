import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { NoAccess } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { momentFor } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { Face } from "../face";

export const metadata: Metadata = { title: "Moment" };

/** One moment by its address. The council opens a reported one here. */
export default async function OneMoment({ params }: PageProps<"/circle/[id]">) {
  const v = await getViewer(), m = momentFor(getDb(), v, Number((await params).id));
  if (!v || !m) return <NoAccess>This moment is over, or it was not shared with you.</NoAccess>;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto max-w-lg">
      <h1 className="sr-only">Moment by {m.name}</h1>
      <div className="mb-3 flex items-center gap-3"><Avatar id={m.user_id} name={m.name} /><p><Link href={`/people/${m.user_id}`} className="font-semibold">{m.name}</Link><span className="hint block">{m.at}</span></p></div>
      <div className="h-[65dvh] overflow-hidden rounded-card"><Face m={m} by={m.user_id} name={m.name} /></div>
      {m.user_id !== v.user.id && <div className="mt-3"><Flag kind="moment" id={m.id} /></div>}
    </div></div>
  );
}
