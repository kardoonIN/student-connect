import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { ActionForm, Submit } from "@/components/form";
import { NoAccess } from "@/components/ui";
import { getViewer, requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { getPlacement, OFFER_KINDS, OFFER_WAYS, payText } from "@/lib/placements";
import { remove } from "../actions";

export async function generateMetadata({ params }: PageProps<"/placements/[id]">): Promise<Metadata> {
  return { title: getPlacement(getDb(), await getViewer(), Number((await params).id))?.company ?? "Placements" };
}

export default async function SharedOffer({ params }: PageProps<"/placements/[id]">) {
  const v = await requireViewer();
  if (!isVerified(v)) return <NoAccess>This opens after the student council confirms your account.</NoAccess>;
  const p = getPlacement(getDb(), v, Number((await params).id));
  if (!p) notFound();
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto grid max-w-xl gap-4">
      <article className="card grid gap-6 p-6 md:p-9">
        <header>
          <h1 className="wrap-anywhere">{p.company}</h1>
          <p className="mt-1 text-lg wrap-anywhere">{p.role}</p>
          {p.pay !== null && <p className="display mt-4 text-3xl font-bold tracking-tight">{payText(p)}</p>}
          <p className="hint mt-1">{OFFER_KINDS[p.kind]}, {p.year}. {OFFER_WAYS[p.way]}.</p>
        </header>
        {p.rounds && <section><h2 className="text-lg">How they selected</h2><p className="mt-1.5 whitespace-pre-line wrap-anywhere">{p.rounds}</p></section>}
        {p.tips && <section><h2 className="text-lg">Advice for juniors</h2><p className="mt-1.5 whitespace-pre-line wrap-anywhere">{p.tips}</p></section>}
        <div className="flex items-center gap-3 border-t border-line pt-5"><Avatar id={p.owner.id} name={p.owner.name} size={52} /><p className="min-w-0 flex-1"><b className="font-semibold">{p.owner.name}</b><span className="hint block">{whoLine(p.owner)}</span></p></div>
        {p.mine ? (
          <div className="grid gap-3"><Link href={`/placements/share?id=${p.id}`} className="btn">Change this</Link>
            <ActionForm action={remove}><input type="hidden" name="id" value={p.id} /><Submit className="btn-danger w-full" confirm="Remove what you shared? This can't be undone.">Remove this</Submit></ActionForm></div>
        ) : <Link href={`/people/${p.owner.id}`} className="btn">Ask {p.owner.name.split(" ")[0]} about it</Link>}
      </article>
      <p className="hint px-5">Told by {p.mine ? "you" : p.owner.name.split(" ")[0]}. The placement cell has not checked it.</p>
      {!p.mine && <div className="px-5"><Flag kind="placement" id={p.id} label="Report this" /></div>}
    </div></div>
  );
}
