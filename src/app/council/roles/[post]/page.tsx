import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Field, SearchBox, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { longDate, todayIST, utcToIST, whoLine } from "@/lib/format";
import { canSeePosts, isCouncil } from "@/lib/permissions";
import { findFor, holders, hostelsFor, mayGive, readPost, whoGives } from "@/lib/roles";
import { endRole, giveRole } from "../../actions";
import { Do, Queue } from "../../queue";

export const metadata: Metadata = { title: "Post" };

/** One post: what it lets a person do, who holds it, and giving it to someone. */
export default async function PostPage({ params, searchParams }: PageProps<"/council/roles/[post]">) {
  const v = await getViewer(), db = getDb(), q = await searchParams;
  if (!v || !canSeePosts(v)) return <NoAccess>This page is for the student council and mess secretaries.</NoAccess>;
  const post = readPost(db, decodeURIComponent((await params).post));
  if (!post) notFound();
  const hostel = post.scope.hostel_id;
  if (hostel ? !hostelsFor(db, v).some(h => h.id === hostel) : !isCouncil(v)) return <NoAccess>You can only open posts that you look after.</NoAccess>;
  const now = holders(db, v).filter(h => h.key === post.key), can = mayGive(v, post), who = typeof q.who === "string" ? q.who.trim().slice(0, 80) : "";
  const from = now.find(h => h.id === Number(q.from) && h.user_id !== v.user.id), choosing = can && (!now.length || !!from || !!who || q.add === "1");
  const found = choosing ? findFor(db, v, post, who).filter(p => !now.some(h => h.user_id === p.id)) : [];
  const here = `/council/roles/${encodeURIComponent(post.key)}`;
  return (
    <Page title={<>{post.title}<span className="block text-soft">{post.place}</span></>} intro={post.can}>
      <Queue>
        <Section title="Who has it now">
          {now.length ? <ul className="rows">{now.map(h => (
            <li key={h.id}>
              <div className="flex items-center gap-3.5">
                <Avatar id={h.user_id} name={h.name} size={52} />
                <div className="min-w-0 flex-1"><h3>{h.name}</h3><p className="hint">{h.ends_at ? `Till ${longDate(utcToIST(h.ends_at))}` : `Since ${longDate(utcToIST(h.starts_at))}`}{!!h.suspended && ". This account is suspended"}</p></div>
              </div>
              {can && (h.user_id === v.user.id ? <p className="hint mt-2">This is you. Someone else has to change your post.</p> : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`${here}?from=${h.id}#choose`} className="btn btn-line btn-small">Hand over<span className="sr-only"> from {h.name}</span></Link>
                  <Do action={endRole} id={h.id}><Submit className="btn-small btn-danger" confirm={`End this post for ${h.name}? They lose its access at once.`}>End<span className="sr-only"> the post of {h.name}</span></Submit></Do>
                </div>
              ))}
            </li>
          ))}</ul> : <Empty>Nobody yet.{can && " Choose a person below."}</Empty>}
          {!can && <p className="mt-4 max-w-prose">{whoGives(db, post)}</p>}
          {can && !choosing && <Link href={`${here}?add=1#choose`} className="btn btn-line mt-4">Give it to one more person</Link>}
        </Section>
        {choosing && (
          <Section title={from ? `Hand over from ${from.name}` : "Give this post"} className="scroll-mt-28">
            <div id="choose" className="scroll-mt-40">
              {from && <p className="mb-4">The next person gets the post and {from.name} loses it, in one step. <Link href={here} className="link">Cancel</Link></p>}
              <Form action={here} role="search" className="mb-4">
                {from && <input type="hidden" name="from" value={from.id} />}
                <SearchBox label="Find a confirmed person by name" placeholder="Find a person by name" name="who" defaultValue={who} minLength={2} autoComplete="off" />
              </Form>
              {found.length ? <ul className="rows">{found.map(p => (
                <li key={p.id}>
                  <details className="group">
                    <summary className="flex min-h-11 list-none items-center gap-3.5 [&::-webkit-details-marker]:hidden">
                      <Avatar id={p.id} name={p.name} /><span className="min-w-0 flex-1"><span className="block font-semibold">{p.name}</span><span className="hint block">{whoLine(p)}</span></span>
                      <span className="tag min-h-11 px-3.5 group-open:hidden">Choose</span>
                    </summary>
                    <Do action={giveRole} id={p.id} className="mt-4 grid gap-4">
                      <input type="hidden" name="post" value={post.key} />{from && <input type="hidden" name="from" value={from.id} />}
                      <div className="fields"><Field label="Last day (optional)" name="ends_on" type="date" min={todayIST()} hint="Without a date, the post lasts until someone ends it." /></div>
                      <Submit className="sm:justify-self-start">{from ? "Hand over" : "Give the post"} to {p.name}</Submit>
                    </Do>
                  </details>
                </li>
              ))}</ul> : who ? <Empty>Nobody who can hold this post has “{who}” in their name. Their account has to be confirmed first. Check the spelling or try only the first name.</Empty>
                : post.role === "class_rep" ? <Empty>Nobody from this class can be chosen yet. Their accounts have to be confirmed first.</Empty>
                : !isCouncil(v) && <Empty>Nobody else is confirmed in this hostel yet.</Empty>}
            </div>
          </Section>
        )}
      </Queue>
    </Page>
  );
}
