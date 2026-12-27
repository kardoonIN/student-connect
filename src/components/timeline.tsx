import Link from "next/link";
import type { TimelineItem } from "@/lib/timeline";
import { longDate, utcToIST } from "@/lib/format";
import type { NoticeRow } from "@/lib/home";
import { NoticeList } from "./notice-list";
import { PostCard } from "./post";
import { Empty, Section } from "./ui";

/** A whole history under month headings. Notices that follow each other share one list. */
export function Timeline({ page: { items, next }, href, first, empty }: { page: { items: TimelineItem[]; next: string | null }; href: string; first: boolean; empty: string }) {
  if (!items.length) return <Empty action={!first && <Link href={href} className="btn btn-line">Back to the newest</Link>}>{first ? empty : "There is nothing older."}</Empty>;
  const months: { name: string; groups: (TimelineItem | NoticeRow[])[] }[] = [];
  for (const i of items) {
    const name = longDate(utcToIST(i.at)).replace(/^\d+ /, "");
    if (months.at(-1)?.name !== name) months.push({ name, groups: [] });
    const { groups } = months.at(-1)!, last = groups.at(-1);
    if (i.notice) { if (Array.isArray(last)) last.push(i.notice); else groups.push([i.notice]); } else groups.push(i);
  }
  return (
    <>
      {months.map(m => <Section key={m.name} title={m.name}><div className="grid gap-4">{m.groups.map(g => Array.isArray(g) ? <NoticeList key={`n${g[0].id}`} notices={g} /> : <PostCard key={`p${g.post!.id}`} post={g.post!} />)}</div></Section>)}
      <p className="flex flex-wrap justify-center gap-2.5">{!first && <Link className="btn btn-line" href={href}>Back to the newest</Link>}{next && <Link className="btn btn-line" href={`${href}?before=${encodeURIComponent(next)}`}>Older</Link>}</p>
    </>
  );
}
