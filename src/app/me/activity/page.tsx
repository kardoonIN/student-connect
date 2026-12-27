import type { Metadata } from "next";
import Link from "next/link";
import { ThingSwatch } from "@/components/hub";
import { Empty, Page, RowLink, Section } from "@/components/ui";
import { myActivity, type Act } from "@/lib/activity";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "My activity" };

const PARTS: [Act["turn"], string][] = [["me", "Your turn"], ["them", "Waiting for someone"], ["done", "Settled"]];

export default async function Activity() {
  const list = myActivity(getDb(), await requireViewer());
  return (
    <Page mark="ticket" title="My activity" intro="What you started, and who acts next.">
      {list.length ? PARTS.map(([turn, title]) => [turn, title, list.filter(a => a.turn === turn)] as const).filter(([, , l]) => l.length).map(([turn, title, l]) => (
        <Section key={turn} title={title}><ul className="rows">{l.map(a => <RowLink key={a.key} href={a.href} title={a.title} note={a.now} picture={<ThingSwatch thing={a.thing} />} />)}</ul></Section>
      )) : <Empty action={<Link href="/explore" className="btn">See what you can do here</Link>}>Nothing yet. When you apply to a club, join an event or ask for something, it stays here until it is settled.</Empty>}
    </Page>
  );
}
