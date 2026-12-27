import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Thing } from "@/components/club";
import { Flag } from "@/components/flag";
import { Summary } from "@/components/fold";
import { ActionForm, Area, Submit } from "@/components/form";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { longDate, plural, whoLine } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { palette, studio } from "@/lib/posters";
import { getTeam, isLooking, teamAsks, teamChat, whyCannotAsk } from "@/lib/teams";
import { answer, ask, leave, remove, save, setOpen } from "../actions";
import { FreeSeat, LOOK, placesLeft, Skills } from "../team-card";
import { TeamFields } from "../team-fields";

async function load(params: Promise<{ id: string }>) {
  const v = await getViewer(), t = getTeam(getDb(), v, Number((await params).id));
  if (!t) notFound();
  return { v, t };
}
export async function generateMetadata({ params }: PageProps<"/team-up/[id]">): Promise<Metadata> {
  return { title: (await load(params)).t.title };
}

/** Like an event ticket: the team's stage, then the facts and the button. The starter also finds the requests here. */
export default async function TeamPage({ params }: PageProps<"/team-up/[id]">) {
  const { v, t } = await load(params), db = getDb();
  const own = t.mine === "starter", asks = teamAsks(db, v, t.id), chat = teamChat(db, v, t.id), why = whyCannotAsk(db, v, t), looking = isLooking(t);
  const [thing, colour] = LOOK[t.kind];
  const id = <input type="hidden" name="id" value={t.id} />;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <div className="mx-auto grid max-w-md grid-cols-1 gap-3 md:max-w-5xl md:grid-cols-[1.1fr_1fr] md:items-start md:gap-4">
        <div className="contents md:grid md:gap-4">
          <header className="relative flex min-h-88 flex-col justify-end overflow-hidden rounded-[2rem] p-6 md:min-h-128 md:p-9" style={{ ...studio(colour), color: palette(colour).fg }}>
            <Thing name={thing} small={false} className="absolute top-0 right-0 w-[64%] [animation:turn-in_.9s_var(--ease-spring)] md:w-[66%]" />
            <h1 className="relative mt-44 max-w-[18ch] wrap-anywhere md:mt-76">{t.title}</h1>
            <p className="relative mt-2 text-lg">{t.kind}{t.starter && <>, by {own ? "you" : <Link className="link" href={`/people/${t.starter.id}`}>{t.starter.name}</Link>}</>}</p>
          </header>

          <section className="card order-3 p-5 md:p-7">
            <h2 className="mb-4">Who is in</h2>
            <ul className="grid gap-4">
              {t.starter && [t.starter, ...t.people].map(p => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar id={p.id} name={p.name} />
                  <p className="min-w-0 flex-1"><Link href={`/people/${p.id}`} className="font-semibold hover:underline">{p.name}</Link><span className="hint block">{p.id === t.starter!.id ? "Started the team" : whoLine(p)}</span></p>
                  {own && p.id !== t.starter!.id && <ActionForm action={remove} quiet>{id}<input type="hidden" name="person" value={p.id} />
                    <Submit className="btn-line btn-small" confirm={`Remove ${p.name}? They lose the group chat and can't ask to join again.`}>Remove<span className="sr-only"> {p.name}</span></Submit></ActionForm>}
                </li>
              ))}
              {!t.starter && <li className="text-soft">{plural(t.places - t.left + 1, "person is", "people are")} in this team. Names show only to confirmed accounts.</li>}
              {t.left > 0 && <li className="flex items-center gap-3 text-soft"><FreeSeat size={44} />{placesLeft(t)}</li>}
            </ul>
          </section>
        </div>

        <div className="contents md:grid md:gap-4">
          {asks.length > 0 && (
            <section className="order-1 md:order-none">
              <h2 className="mt-3 mb-3 px-1 md:mt-0">{plural(asks.length, "person wants", "people want")} to join</h2>
              <p className="mb-3 px-1 text-soft">{t.left ? `You have ${plural(t.left, "place")} left.` : "Your team is full. Add places or remove someone before you accept."}</p>
              <ul className="grid gap-2.5">{asks.map(p => (
                <li key={p.id} className="rounded-card bg-marker p-4 text-on-marker">
                  <div className="flex items-center gap-3"><Avatar id={p.id} name={p.name} size={52} /><p className="min-w-0"><Link href={`/people/${p.id}`} className="font-semibold hover:underline">{p.name}</Link><span className="block text-[.9375rem] opacity-80">{whoLine(p)}</span></p></div>
                  {p.note && <p className="mt-3 rounded-inner bg-on-marker/10 px-4 py-3 whitespace-pre-line wrap-anywhere">{p.note}</p>}
                  <ActionForm action={answer} className="mt-3.5">{id}<input type="hidden" name="person" value={p.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <Submit name="answer" value="accept" disabled={!t.left} className="btn-small bg-on-marker text-marker hover:bg-on-marker/85">Accept</Submit>
                      <Submit name="answer" value="decline" className="btn-small bg-on-marker/15 text-on-marker hover:bg-on-marker/25">Decline</Submit>
                    </div>
                  </ActionForm>
                </li>
              ))}</ul>
            </section>
          )}

          <section className="card order-2 rounded-[2rem] p-6 md:order-none md:p-9">
            <dl className="mb-6 grid grid-cols-2 gap-5 [&_dd]:text-lg/6 [&_dd]:font-semibold [&_dt]:text-soft">
              <div><dt>Places</dt><dd>{t.left ? `${t.left} of ${t.places} left` : "Full"}</dd></div>
              <div><dt>{looking ? "Open till" : "Joining"}</dt><dd>{looking ? longDate(t.closes_on) : "Closed"}</dd></div>
            </dl>
            {t.about && <p className="max-w-prose whitespace-pre-line wrap-anywhere">{t.about}</p>}
            <Skills team={t} />

            <div className="mt-8 grid gap-3">
              {chat && <Link href={`/chat/${chat}`} className="btn min-h-14 text-lg">Open group chat</Link>}
              {own ? <>
                {!asks.length && looking && <p className="hint">No one is waiting for an answer. You get an alert when someone asks to join.</p>}
                <details>
                  <Summary>Change the details</Summary>
                  <ActionForm action={save} className="mt-3 grid gap-6">{id}<TeamFields t={t} /><Submit>Save changes</Submit></ActionForm>
                </details>
                {t.status === "open" ? <ActionForm action={setOpen}>{id}<Submit name="open" value="0" className="btn-danger w-full" confirm="Close this team? No one can ask to join after that. The group chat stays.">Close the team</Submit></ActionForm>
                  : t.left > 0 && <ActionForm action={setOpen}>{id}<Submit name="open" value="1" className="btn-line w-full">Open it again</Submit></ActionForm>}
              </> : t.mine === "in" ? <ActionForm action={leave}>{id}<Submit className="btn-danger w-full" confirm="Leave this team? You also lose the group chat.">Leave the team</Submit></ActionForm>
                : t.mine === "asked" ? <><p className="rounded-inner bg-wash px-4 py-3.5"><b>You asked to join.</b> You get an alert when {t.starter!.name} answers.</p><ActionForm action={leave}>{id}<Submit className="btn-line w-full">Take back my request</Submit></ActionForm></>
                  : !why ? (
                    <ActionForm action={ask} className="grid gap-4">{id}
                      <Area label="Say something about you (optional)" name="note" rows={3} maxLength={300} addIdeas ideas={t.skills.length ? t.skills.map(s => `I can help with ${s}.`) : undefined} hint={`Only ${t.starter!.name} can read this.`} />
                      <Submit className="min-h-14 text-lg">Ask to join</Submit>
                    </ActionForm>
                  ) : <><p className="rounded-inner bg-wash px-4 py-3.5 font-semibold">{why}</p>
                    {!v && <Link href={`/signin?next=/team-up/${t.id}`} className="btn min-h-14 text-lg">Sign in</Link>}</>}
            </div>
          </section>
          {!own && isVerified(v) && <div className="order-4 px-5 md:order-none"><Flag kind="team" id={t.id} label="Report this team" /></div>}
        </div>
      </div>
    </div>
  );
}
