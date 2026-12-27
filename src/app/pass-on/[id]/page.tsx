import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { askToTalk } from "@/app/people/actions";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { ActionForm, Submit } from "@/components/form";
import { NoAccess, RowLink } from "@/components/ui";
import { getViewer, requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { getListing, LISTING_KINDS, type ListingRow } from "@/lib/listings";
import { lostMatches } from "@/lib/lost-match";
import { talkState } from "@/lib/people";
import { isVerified } from "@/lib/permissions";
import { end } from "../actions";
import { kindLook, posted, rupees } from "../item-tag";

export async function generateMetadata({ params }: PageProps<"/pass-on/[id]">): Promise<Metadata> {
  return { title: getListing(getDb(), await getViewer(), Number((await params).id))?.title ?? "Pass it on" };
}

const DONE: Record<ListingRow["kind"], string> = { lost: "I found it", found: "It is back with its owner", give: "It is gone", lend: "It is lent out", sell: "It is sold", want: "I got it" };
const ADVICE: Partial<Record<ListingRow["kind"], string>> = {
  lost: "Found it? Tell the owner where you saw it, and meet on campus to give it back.",
  found: "Is it yours? Tell the finder something only the owner would know, such as a mark on it.",
  sell: "The app does not take payments. Meet on campus and check the thing before you pay.",
};

export default async function Item({ params }: PageProps<"/pass-on/[id]">) {
  const v = await requireViewer(), db = getDb();
  if (!isVerified(v)) return <NoAccess>This opens after the student council confirms your account.</NoAccess>;
  const l = getListing(db, v, Number((await params).id));
  if (!l) notFound();
  const matches = l.mine && l.status === "open" ? lostMatches(db, v, l) : [];
  const { talk, slug, takesAsks } = talkState(db, v, l.owner.id), id = <input type="hidden" name="id" value={l.id} />;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto grid max-w-xl gap-4">
      <article className="overflow-hidden rounded-[2rem] bg-paper">
        <header className="p-6 md:p-9" style={kindLook(l.kind)}>
          <p className="text-lg font-semibold">{LISTING_KINDS[l.kind]}</p>
          <h1 className="mt-1 wrap-anywhere">{l.title}</h1>
          {l.price !== null && <p className="display mt-2 text-2xl font-bold">{rupees(l.price)}</p>}
        </header>
        {l.photo && (
          // eslint-disable-next-line @next/next/no-img-element -- opens only for signed-in people, so the picture service can't fetch it
          <img src={`/api/photos/${l.photo}`} alt={l.photo_alt} width={l.photo_w!} height={l.photo_h!} className="max-h-[70vh] w-full bg-wash object-contain" />
        )}
        <div className="grid gap-5 p-6 md:p-9">
          {l.about && <p className="whitespace-pre-line wrap-anywhere">{l.about}</p>}
          <p className="hint wrap-anywhere">{l.place && <>{l.place}. </>}Posted {posted(l).toLowerCase()}.</p>
          {l.mine ? (l.status === "open" ? (
            <div className="grid gap-3">
              {(l.kind === "lost" || l.kind === "found") && (matches.length > 0 ? <section className="mb-3"><h2 className="mb-3 text-xl/6!">This may be it</h2>
                <ul className="rows">{matches.map(m => <RowLink key={m.id} href={`/pass-on/${m.id}`} title={m.title} note={[m.place, `Posted ${posted(m).toLowerCase()}`].filter(Boolean).join(". ")} />)}</ul></section>
                : <p className="mb-2 rounded-inner bg-wash px-4 py-3.5">{l.kind === "lost" ? "Nothing like it has been found yet. You get an alert as soon as someone posts it." : "Nobody has posted this as lost yet. When the owner does, you both know."}</p>)}
              <ActionForm action={end}>{id}<Submit name="how" value="done" className="min-h-14 w-full text-lg" confirm="Close this post? It leaves the list, and its photo is deleted.">{DONE[l.kind]}</Submit></ActionForm>
              <ActionForm action={end}>{id}<Submit name="how" value="removed" className="btn-danger w-full" confirm="Remove this post and its photo?">Remove this post</Submit></ActionForm>
            </div>
          ) : <p className="rounded-inner bg-wash px-4 py-3.5 font-semibold">This is done, so others don&rsquo;t see it any more.</p>) : (
            <div className="grid gap-4 border-t border-line pt-5">
              <div className="flex items-center gap-3"><Avatar id={l.owner.id} name={l.owner.name} size={52} /><p className="min-w-0"><Link href={`/people/${l.owner.id}`} className="font-semibold hover:underline">{l.owner.name}</Link><span className="hint block">{whoLine(l.owner)}</span></p></div>
              {ADVICE[l.kind] && <p>{ADVICE[l.kind]}</p>}
              {talk === "open" ? <Link href={`/chat/${slug}`} className="btn min-h-14 text-lg">Message {l.owner.name.split(" ")[0]}</Link>
                : talk === "asked" ? <p className="rounded-inner bg-wash px-4 py-3.5">You asked to connect. You can chat when {l.owner.name} accepts.</p>
                  : talk === "refused" ? <p className="rounded-inner bg-wash px-4 py-3.5">{l.owner.name} is not connecting right now.</p>
                    : talk === "none" && !takesAsks ? <p className="rounded-inner bg-wash px-4 py-3.5">{l.owner.name} does not take requests from everyone, so you can&rsquo;t write to them here.</p>
                      : <ActionForm action={askToTalk}><input type="hidden" name="id" value={l.owner.id} /><Submit className="min-h-14 w-full text-lg">{talk === "asks me" ? "Accept and chat" : "Ask to connect"}</Submit>
                        <p className="hint mt-2">You can chat privately once you are connected.</p></ActionForm>}
            </div>
          )}
        </div>
      </article>
      {!l.mine && <div className="px-5"><Flag kind="listing" id={l.id} label="Report this post" /></div>}
    </div></div>
  );
}
