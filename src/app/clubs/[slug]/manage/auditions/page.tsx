import type { Metadata } from "next";
import Link from "next/link";
import { Thing } from "@/components/club";
import { Empty, NoAccess, Page } from "@/components/ui";
import { clubAuditions, isOpen } from "@/lib/auditions";
import { longDate, plural } from "@/lib/format";
import { canRunAuditions } from "@/lib/permissions";
import { desk } from "../load";

export const metadata: Metadata = { title: "Auditions" };

export default async function Auditions({ params }: PageProps<"/clubs/[slug]/manage/auditions">) {
  const { slug, v, db, club } = await desk(params), at = `/clubs/${slug}/manage/auditions`;
  if (!canRunAuditions(v, club.id)) return <NoAccess>Only the audition team of {club.name} can open this.</NoAccess>;
  const all = clubAuditions(db, v, club.id);
  return (
    <Page mark={club} title="Auditions" intro={club.name} action={<Link href={`${at}/new`} className="btn">New audition</Link>}>
      {all.length ? <ul className="rows">{all.map(a => (
        <li key={a.id} className="relative flex items-center justify-between gap-4">
          <div><Link href={a.draft ? `${at}/${a.id}/edit` : `${at}/${a.id}`} className="font-semibold after:absolute after:inset-0">{a.title}</Link>
            <p className="hint">{a.draft ? "Only your team can see it" : `${isOpen(a) ? `Open till ${longDate(a.closes_on)}` : "Closed"}, ${plural(a.applied, "application")}`}</p></div>
          {a.draft ? <span className="tag">Draft</span> : a.waiting > 0 ? <span className="tag tag-hot">{a.waiting} new</span> : null}
        </li>))}</ul>
        : <Empty picture={<Thing name="ticket" />} action={<Link href={`${at}/new`} className="btn">Open the first one</Link>}>You have not run an audition here yet. We have ready forms for music, dance, drama, coding, sports and more.</Empty>}
    </Page>
  );
}
