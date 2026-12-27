import type { Metadata } from "next";
import Link from "next/link";
import { PostCard } from "@/components/post";
import { Empty, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { postingAs } from "@/lib/events";
import { feed } from "@/lib/posts";

export const metadata: Metadata = { title: "Club updates" };
const SHOWN = 20;

export default async function Updates({ searchParams }: PageProps<"/updates">) {
  const v = await getViewer(), db = getDb(), before = Number((await searchParams).before) || undefined;
  const posts = feed(db, v, { limit: SHOWN + 1, before }), more = posts.length > SHOWN;
  return (
    <Page title="Club updates" intro="What the clubs are doing, newest first." action={v && postingAs(db, v, "posts").length > 0 && <Link href="/updates/new" className="btn">Post an update</Link>}>
      {posts.length ? <ul className="grid gap-4">{posts.slice(0, SHOWN).map(p => <li key={p.id}><PostCard post={p} /></li>)}</ul>
        : <Empty action={<Link className="btn btn-line" href="/clubs">See the clubs</Link>}>{before ? "There are no older updates." : "No club has posted an update yet. Open a club to see its auditions and events."}</Empty>}
      {more && <p className="mt-6 text-center"><Link className="btn btn-line" href={`/updates?before=${posts[SHOWN - 1].id}`}>Older updates</Link></p>}
    </Page>
  );
}
