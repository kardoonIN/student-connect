import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { Thing } from "@/components/club";
import { Flag } from "@/components/flag";
import { Summary } from "@/components/fold";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { tone } from "@/components/hub";
import { notch, OutingArt, outingColour, PlanTags } from "@/components/plan";
import { NoAccess } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb, type Plan } from "@/lib/db";
import { addDays, clock, longDate, plural, shortDate, whoLine } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { canTakeMore, getPlan, goingAround, isOver, OUTINGS, parentText, PLAN_AUDIENCES, planAsks, planChat, TRANSPORT, whyCannotJoin, type Direction, type OutingType, type PlanRow } from "@/lib/plans";
import { palette, studio } from "@/lib/posters";
import { answer, cancel, join, leave, remove, save, setOpen } from "./actions";
import { JourneyBasics, OutingBasics, PlanExtras } from "./plan-fields";
import { ShareTrip } from "./share-trip";

const CITY = "relative flex items-center gap-4 before:size-3.5 before:shrink-0 before:rounded-full before:border-3 before:border-current";

function Top({ p }: { p: PlanRow }) {
  if (p.kind === "outing") return (
    <header className="relative flex min-h-84 flex-col justify-end overflow-hidden rounded-t-[2rem] p-6 pb-7 md:min-h-104 md:p-9" style={{ ...studio(outingColour(p.type)), color: palette(outingColour(p.type)).fg, ...notch("bottom") }}>
      <OutingArt type={p.type} small={false} className="absolute top-0 right-0 w-[62%] [animation:turn-in_.9s_var(--ease-spring)]" />
      <h1 className="relative mt-40 max-w-[18ch] wrap-anywhere md:mt-56">{p.title}</h1>
      <p className="relative mt-1.5 text-lg">{OUTINGS[p.type as OutingType]}, {p.to_place}</p>
    </header>
  );
  return (
    <header className="relative flex min-h-72 flex-col justify-end overflow-hidden rounded-t-[2rem] p-6 pb-7 md:min-h-96 md:p-9" style={{ ...tone("train"), ...notch("bottom") }}>
      <Thing name="train" small={false} className="absolute -top-2 -right-4 w-[56%] [animation:turn-in_.9s_var(--ease-spring)]" />
      <h1 className="relative mt-38 grid gap-3 wrap-anywhere md:mt-44">
        <span aria-hidden className="absolute top-[1.4rem] bottom-[1.4rem] left-[.34rem] border-l-3 border-dotted border-current opacity-50" />
        <span className={CITY}>{p.from_place}</span><span className="sr-only">to</span><span className={CITY}>{p.to_place}</span>
      </h1>
      {p.title.startsWith("[Sample]") && <p className="relative mt-3">[Sample]</p>}
    </header>
  );
}
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="min-w-0"><dt>{label}</dt><dd className="wrap-anywhere">{children}</dd></div>;

/** One plan as a ticket: where and when on top, the tear line, then the facts and the one thing to do next. */
export async function PlanPage({ kind, id }: { kind: Plan["kind"]; id: number }) {
  const v = await requireViewer(), db = getDb();
  if (!isVerified(v)) return <NoAccess>Journeys and outings open after the student council confirms your account.</NoAccess>;
  const p = getPlan(db, v, id, kind);
  if (!p) notFound();
  const own = p.mine === "starter", inside = own || p.mine === "in", journey = kind === "journey", over = isOver(p), chat = planChat(db, p), asks = planAsks(db, v, id), why = whyCannotJoin(db, v, p);
  const other = journey && !over ? goingAround(db, v, { city: p.city, type: p.type as Direction, date: p.on_date, except: p.id }) : 0;
  const others = p.people, unseen = p.count - others.length - (p.starter ? 1 : 0) - p.avoid;
  const hidden = <><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value={kind} /></>;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <div className="mx-auto grid max-w-md grid-cols-1 gap-4 md:max-w-5xl md:grid-cols-[1.1fr_1fr] md:items-start">
        <div className="grid gap-4">
          <article>
            <Top p={p} />
            <div className="rounded-b-[2rem] border-t-2 border-dashed border-line bg-paper p-6 md:p-9" style={notch("top")}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 [&_dd]:text-lg/6 [&_dd]:font-semibold [&_dt]:text-soft">
                <Fact label="Date">{longDate(p.on_date)}</Fact>
                <Fact label="Time">{p.at_time ? clock(`${p.on_date}T${p.at_time}`) : p.part || "Not decided"}</Fact>
                {journey ? <Fact label="By">{TRANSPORT[p.transport as keyof typeof TRANSPORT]}{p.number && `, ${p.number}`}</Fact> : <Fact label="Cost each">{p.cost || "Not decided"}</Fact>}
                <Fact label="Going">{p.count}{p.left !== null && <span className="font-normal">{p.left ? `, ${plural(p.left, "place")} left` : ", full"}</span>}</Fact>
                {inside && <div className="col-span-2"><dt>Meet at</dt><dd className="wrap-anywhere">{p.meet || "Not decided. Settle it in the chat."}</dd></div>}
              </dl>
              {p.about && <p className="mt-6 whitespace-pre-line wrap-anywhere">{p.about}</p>}
              <div className="mt-5 flex flex-wrap gap-2 empty:hidden"><PlanTags p={p} />{own && <span className="tag">{PLAN_AUDIENCES[p.audience as keyof typeof PLAN_AUDIENCES]}</span>}</div>

              <div className="mt-6 grid gap-3">
                {over && <p className="rounded-inner bg-wash px-4 py-3.5 font-semibold">This plan is over.</p>}
                {chat && <Link href={`/chat/${chat}`} className="btn min-h-14 text-lg">Open the chat</Link>}
                {p.mine === "asked" ? <><p className="rounded-inner bg-wash px-4 py-3.5"><b>You asked to join.</b> You get an alert when {p.starter?.name ?? "they"} answers.</p>
                  <ActionForm action={leave}>{hidden}<Submit className="btn-line w-full">Take back my request</Submit></ActionForm></>
                  : !inside && (why ? <p className="rounded-inner bg-wash px-4 py-3.5 font-semibold">{why}</p> : (
                    <ActionForm action={join} className="grid gap-4">{hidden}
                      {p.join_by === "ask" && <Area label="Say something about you (optional)" name="note" rows={2} maxLength={300} hint={`Only ${p.starter!.name} can read this.`} />}
                      <Submit className="min-h-14 text-lg">{p.join_by === "ask" ? "Ask to join" : "Join"}</Submit>
                      <p className="hint">Once you are in, you see the meeting point{journey && ", the exact time"} and the chat. The others see your name.</p>
                    </ActionForm>
                  ))}
              </div>
            </div>
          </article>
        </div>

        <div className="grid gap-4">
          {asks.length > 0 && (
            <section>
              <h2 className="mb-3 px-1">{plural(asks.length, "person wants", "people want")} to join</h2>
              <ul className="grid gap-2.5">{asks.map(a => (
                <li key={a.id} className="rounded-card bg-marker p-4 text-on-marker">
                  <div className="flex items-center gap-3"><Avatar id={a.id} name={a.name} size={52} /><p className="min-w-0"><Link href={`/people/${a.id}`} className="font-semibold hover:underline">{a.name}</Link><span className="block text-[.9375rem] opacity-80">{whoLine(a)}</span></p></div>
                  {a.note && <p className="mt-3 rounded-inner bg-on-marker/10 px-4 py-3 whitespace-pre-line wrap-anywhere">{a.note}</p>}
                  <ActionForm action={answer} className="mt-3.5">{hidden}<input type="hidden" name="person" value={a.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <Submit name="answer" value="accept" className="btn-small bg-on-marker text-marker hover:bg-on-marker/85">Accept</Submit>
                      <Submit name="answer" value="decline" className="btn-small bg-on-marker/15 text-on-marker hover:bg-on-marker/25">Decline</Submit>
                    </div>
                  </ActionForm>
                </li>
              ))}</ul>
            </section>
          )}

          <section className="card p-5 md:p-7">
            <h2 className="mb-4">Who is going</h2>
            <ul className="grid gap-4">
              {(p.starter ? [p.starter, ...others] : others).map(x => (
                <li key={x.id} className="flex items-center gap-3">
                  <Avatar id={x.id} name={x.name} />
                  <p className="min-w-0 flex-1"><Link href={`/people/${x.id}`} className="font-semibold hover:underline">{x.id === v.user.id ? "You" : x.name}</Link><span className="hint block">{x.id === p.starter?.id ? "Shared this plan" : whoLine(x)}</span></p>
                  {own && x.id !== v.user.id && !over && <ActionForm action={remove} quiet>{hidden}<input type="hidden" name="person" value={x.id} />
                    <Submit className="btn-line btn-small" confirm={`Remove ${x.name}? They lose the chat and can't join again.`}>Remove<span className="sr-only"> {x.name}</span></Submit></ActionForm>}
                </li>
              ))}
              {p.avoid > 0 && <li className="rounded-inner bg-alert/10 px-4 py-3 font-semibold">{plural(p.avoid, "person you blocked is", "people you blocked are")} also in this plan.</li>}
              {!inside && unseen > 0 && <li className="text-soft">And {plural(unseen, "more person", "more people")}. You see their names once you are in.</li>}
            </ul>
            <p className="hint mt-4">Open a person&rsquo;s name to connect with them, or to block or report them.</p>
          </section>

          {inside && !over && <details className="card p-5 md:px-7">
            <Summary>Tell a parent about this trip</Summary>
            <p className="hint">This text has your own details only, and nobody else&rsquo;s name.</p>
            <ShareTrip text={parentText(v, p)} />
          </details>}

          <section className="card p-5 md:p-7">
            <h2 className="text-lg">Travel safely</h2>
            <p className="mt-1.5">The college does not check these trips or the people in them. Meet in a public place and tell someone where you are going.</p>
            <div className="mt-4 grid grid-cols-2 gap-2"><a href="tel:112" className="btn btn-danger btn-small px-2">Emergency 112</a><a href="tel:181" className="btn btn-line btn-small px-2">Women&rsquo;s line 181</a></div>
            {journey && !over && <p className="mt-5 border-t border-line pt-4">{p.transport === "train" && <><a href="https://www.irctc.co.in/nget/train-search" target="_blank" rel="noreferrer" className="link">Book your own ticket on IRCTC</a>. </>}This app does not book tickets or take money.</p>}
          </section>

          {other > 0 && <p className="px-1"><Link className="link" href={`/journeys?city=${encodeURIComponent(p.city)}&way=${p.type}&date=${p.on_date}`}>{plural(other, "other person is", "other people are")} travelling {p.type === "home" ? "to" : "from"} {p.city}</Link> between {shortDate(addDays(p.on_date, -1))} and {shortDate(addDays(p.on_date, 1))}.</p>}

          {own && !over && (
            <section className="card grid gap-3 p-5 md:p-7">
              <details>
                <Summary>Change the details</Summary>
                <ActionForm action={save} className="mt-3 grid gap-6">{hidden}
                  {journey ? <JourneyBasics p={p} /> : <><Field label="Title" name="title" required minLength={5} maxLength={80} defaultValue={p.title} /><OutingBasics p={p} /></>}
                  <PlanExtras p={p} /><Submit>Save changes</Submit>
                </ActionForm>
              </details>
              {(p.status === "closed" || canTakeMore(p)) && <ActionForm action={setOpen}>{hidden}<Submit name="open" value={p.status === "open" ? "0" : "1"} className="btn-line w-full">{p.status === "open" ? "Stop taking people" : "Let people join again"}</Submit></ActionForm>}
              <ActionForm action={cancel}>{hidden}<Submit className="btn-danger w-full" confirm="Cancel this plan? Everyone in it is told, and the chat closes.">Cancel the plan</Submit></ActionForm>
            </section>
          )}
          {p.mine === "in" && !over && <ActionForm action={leave}>{hidden}<Submit className="btn-danger w-full" confirm="Leave this plan? You also lose the chat.">Leave</Submit></ActionForm>}
          {!own && <div className="px-5"><Flag kind="plan" id={p.id} label="Report this plan" /></div>}
        </div>
      </div>
    </div>
  );
}
