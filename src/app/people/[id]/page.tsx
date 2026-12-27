import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, hueOf } from "@/components/avatar";
import { ActionForm, Submit } from "@/components/form";
import { ClubSwatch } from "@/components/club";
import { Flag } from "@/components/flag";
import { Empty, NoAccess, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { dayMonth } from "@/lib/birthdays";
import { inMyCircle } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { findPerson, postOf, rolesSeenBy, talkState } from "@/lib/people";
import { add, remove } from "../../circle/actions";
import { askToTalk, block, unblock } from "../actions";

type Props = PageProps<"/people/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findPerson(getDb(), await getViewer(), Number((await params).id))?.name ?? "People" };
}

export default async function Profile({ params }: Props) {
  const v = await getViewer(), db = getDb(), p = findPerson(db, v, Number((await params).id));
  if (!v || !p) return <NoAccess>{v?.user.verified ? "This profile is not open to you, or the account is no longer active." : "Profiles open only for people with a confirmed account."}</NoAccess>;
  const interests = JSON.parse(p.interests) as string[], mine = JSON.parse(v.user.interests) as string[];
  const roles = rolesSeenBy(db, v, p.id), me = p.id === v.user.id, { talk, blocked, slug, takesAsks } = talkState(db, v, p.id);
  const more = [p.city && `From ${p.city}`, p.birthday && `Birthday ${dayMonth(p.birthday)}`].filter(Boolean).join(". "), close = inMyCircle(db, v, p.id);
  return (
    <div className="gutter pt-3 pb-16 md:pt-8"><div className="mx-auto max-w-2xl">
      <header className="relative -mx-(--gutter) -mt-19 flex min-h-76 flex-col justify-end overflow-hidden rounded-b-[2.25rem] px-(--gutter) pt-20 pb-6 text-white [corner-shape:squircle] md:mx-0 md:mt-0 md:rounded-[2.25rem] md:p-9"
        style={{ background: `radial-gradient(130% 100% at 20% 0%, oklch(.52 .16 ${hueOf(p.id)}), oklch(.42 .15 ${hueOf(p.id) + 10}) 55%, oklch(.33 .12 ${hueOf(p.id) + 18}))` }}>
        <span className="mb-4 w-fit rounded-full shadow-[0_0_0_4px_#fff]"><Avatar id={p.id} name={p.name} size={92} /></span>
        <h1 className="wrap-anywhere">{p.name}</h1><p className="mt-1.5 text-lg/6">{whoLine(p)}</p>
      </header>
      <div className="mt-5 mb-8 grid gap-1">
        {p.headline && <p className="text-xl/7 font-semibold">{p.headline}</p>}
        {more && <p className="text-soft">{more}</p>}
        {p.bio ? <p className="mt-3 max-w-prose whitespace-pre-line">{p.bio}</p> : me && <p className="mt-3 text-soft">You have not written anything about yourself yet.</p>}
        {me && <Link href="/me" className="btn btn-line mt-4 justify-self-start">Edit your profile</Link>}
        {interests.length > 0 && <ul aria-label="Interests" className="mt-4 flex flex-wrap gap-2">{interests.map(i => <li key={i} className={`tag min-h-8 px-3.5 text-[.9375rem] ${mine.includes(i) && !me ? "tag-marker" : "bg-paper"}`}>{i}{mine.includes(i) && !me && <span className="sr-only">, you too</span>}</li>)}</ul>}
      </div>

      {p.can_help && <section className="card mb-8 p-5"><h2 className="text-lg">Can help with</h2><p className="mt-1">{p.can_help}</p></section>}

      {!me && !blocked && (
        <div className="mb-3">
          {talk === "open" && (
            <div className="flex flex-wrap items-start gap-3">
              <Link href={`/chat/${slug}`} className="btn px-8">Message</Link>
              <ActionForm action={close ? remove : add}><input type="hidden" name="id" value={p.id} /><Submit className="btn-line">{close ? "Remove from close circle" : "Add to close circle"}</Submit></ActionForm>
            </div>
          )}
          {talk === "asked" && <p className="card p-5">You asked to connect. You can chat when {p.name} accepts.</p>}
          {talk === "refused" && <p className="card p-5">{p.name} is not connecting right now. You can still write in the open chats.</p>}
          {talk === "none" && !takesAsks && <p className="card p-5">{p.name} chose who can ask to connect. You can still write in the open chats.</p>}
          {((talk === "none" && takesAsks) || talk === "asks me") && (
            <ActionForm action={askToTalk}>
              <input type="hidden" name="id" value={p.id} />
              <Submit className="px-8">{talk === "none" ? "Connect" : "Accept"}</Submit>
              <p className="hint mt-2">{talk === "none" ? `You can chat privately once ${p.name} accepts.` : `${p.name} wants to connect with you.`}</p>
            </ActionForm>
          )}
        </div>
      )}

      {!me && (
        <div className="mb-10 grid gap-1">
          {blocked && <p className="max-w-prose">You blocked {p.name}. You do not see their messages, and they can’t connect with you.</p>}
          <div className="flex flex-wrap items-start gap-x-6">
            <ActionForm action={blocked ? unblock : block}>
              <input type="hidden" name="id" value={p.id} />
              <Submit className={blocked ? "btn-line btn-small" : "btn-danger btn-small"} confirm={blocked ? undefined : `Block ${p.name}? You will not see their messages, and they can't connect with you. They are not told.`}>{blocked ? "Unblock" : "Block"}</Submit>
            </ActionForm>
            <Flag kind="person" id={p.id} />
          </div>
        </div>
      )}

      <Section title="Clubs and posts">
        {roles.length ? (
          <ul className="rows">
            {roles.map((r, i) => (
              <li key={i} className="flex items-center gap-3">
                {r.slug ? <><ClubSwatch club={{ palette: r.palette!, texture: r.texture! }} /><span><Link href={`/clubs/${r.slug}`} className="font-semibold hover:underline">{r.name}</Link><span className="hint block">{r.title ?? "Member"}</span></span></>
                  : <span><b className="font-semibold">{postOf(r)}</b><span className="hint block">{r.title}</span></span>}
              </li>
            ))}
          </ul>
        ) : <Empty>{me ? "You are" : `${p.name} is`} not in a club yet.</Empty>}
      </Section>
    </div></div>
  );
}
