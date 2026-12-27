import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ActionForm, Submit } from "@/components/form";
import { Empty, Page, Section } from "@/components/ui";
import { AUDIENCES } from "@/lib/audience";
import { getViewer } from "@/lib/auth";
import { canAdd, circlePeople, clearMoments, liveMoments } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { deletePhoto } from "@/lib/photos";
import { add, remove } from "./actions";
import { Orbit } from "./orbit";

export const metadata: Metadata = { title: "Close circle" };

export default async function Circle() {
  const v = await getViewer();
  if (!isVerified(v)) return (
    <Page title="Close circle"><Empty action={!v && <Link href="/signin" className="btn">Sign in</Link>}>
      {v ? "You can choose your closest people after the student council confirms your account." : "Share things only with the people you choose. Sign in to start."}
    </Empty></Page>
  );
  const db = getDb();
  clearMoments(db).forEach(deletePhoto);
  const circle = circlePeople(db, v), free = canAdd(db, v);
  return (
    <Page wide title="Close circle" intro="Your closest people. No one is told who is in it, or that you added or removed them." action={<Link href="/circle/new" className="btn">Share a moment</Link>}>
      <div className="grid grid-cols-1 gap-x-14 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0"><Orbit me={{ id: v.user.id, name: v.user.name }} circle={circle.map(({ id, name }) => ({ id, name }))} sharers={liveMoments(db, v)} seenBy={AUDIENCES} /></div>
        <div className="min-w-0">
          <Section title="In your circle">
            {circle.length ? <ul className="rows">{circle.map(p => (
              <li key={p.id}><ActionForm action={remove} quiet className="flex items-center gap-3.5">
                <input type="hidden" name="id" value={p.id} /><Avatar id={p.id} name={p.name} />
                <span className="min-w-0 flex-1"><Link href={`/people/${p.id}`} className="font-semibold">{p.name}</Link><span className="hint block">{whoLine(p)}</span></span>
                <Submit className="btn-line btn-small">Remove<span className="sr-only"> {p.name}</span></Submit>
              </ActionForm></li>
            ))}</ul> : <p className="card p-5">Empty for now. Add someone you trust{free.length ? " from the list below" : ""}.</p>}
          </Section>
          <Section title="Add someone">
            {free.length ? <ul className="rows max-h-112 overflow-y-auto">{free.map(p => (
              <li key={p.id}><ActionForm action={add} quiet className="flex items-center gap-3.5">
                <input type="hidden" name="id" value={p.id} /><Avatar id={p.id} name={p.name} />
                <span className="min-w-0 flex-1"><b className="font-semibold">{p.name}</b><span className="hint block">{whoLine(p)}</span></span>
                <Submit className="btn-small">Add<span className="sr-only"> {p.name}</span></Submit>
              </ActionForm></li>
            ))}</ul> : <Empty action={<Link href="/people" className="btn btn-line">Find people</Link>}>{circle.length ? "All your connections are already in." : "You can add only people you are connected with."}</Empty>}
          </Section>
        </div>
      </div>
      <p className="hint max-w-prose">You can also keep your birthday, city and other details to this circle. <Link href="/me#privacy" className="link">Choose who sees what</Link></p>
    </Page>
  );
}
