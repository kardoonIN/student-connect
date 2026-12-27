import type { Metadata } from "next";
import Link from "next/link";
import { Summary } from "@/components/fold";
import { ActionForm, Choice, Submit } from "@/components/form";
import { Empty, Page, RowLink, Section } from "@/components/ui";
import { alerts } from "@/lib/alerts";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { utcToIST } from "@/lib/format";
import { todos } from "@/lib/home";
import { HOW, TOPICS, wantsOf } from "@/lib/topics";
import { wants } from "./actions";
import { AlertList } from "./alert-list";

export const metadata: Metadata = { title: "Alerts" };

export default async function Alerts({ searchParams }: PageProps<"/notifications">) {
  const v = await requireViewer(), db = getDb(), archived = (await searchParams).show === "archived", todo = archived ? [] : todos(db, v), now = wantsOf(v.user);
  const list = alerts(db, v, archived).map(({ created_at, ...a }) => ({ ...a, at: utcToIST(created_at) }));
  return (
    <Page title="Alerts">
      <nav aria-label="Which alerts" className="segments mb-7"><Link href="/notifications" replace aria-current={archived ? undefined : "page"}>Now</Link><Link href="/notifications?show=archived" replace aria-current={archived ? "page" : undefined}>Archived</Link></nav>
      {todo.length > 0 && <Section title="Waiting for you"><ul className="rows">{todo.map(t => <RowLink key={t.href + t.text} href={t.href} title={t.text} note={t.detail} />)}</ul></Section>}
      <div className="mb-10 md:mb-14">{list.length ? <AlertList key={String(archived)} alerts={list} archived={archived} />
        : archived ? <Empty>Nothing is archived. Press Edit in your alerts to put some away.</Empty>
        : <Empty action={<Link href="/clubs" className="btn btn-line">See the clubs</Link>}>No alerts yet. When a club answers your application or someone asks to talk, it shows here.</Empty>}</div>
      {!archived && <div className="rows"><details id="choose"><Summary>Choose your news<span className="hint block font-normal">In exam mode, all of this waits until your tests are over</span></Summary>
        <ActionForm action={wants} className="grid gap-5 pt-4 pb-2">
          <div className="grid gap-5 sm:grid-cols-3">{Object.entries(TOPICS).map(([t, name]) => <Choice key={t} label={name} name={t} defaultValue={now[t as keyof typeof TOPICS]}>{Object.entries(HOW).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</Choice>)}</div>
          <p className="hint">Answers, changed or cancelled events, urgent notices and safety alerts always come at once.</p>
          <Submit className="sm:justify-self-start">Save</Submit>
        </ActionForm>
      </details></div>}
    </Page>
  );
}
