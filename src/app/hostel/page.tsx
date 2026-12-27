import type { Metadata } from "next";
import Link from "next/link";
import { Summary } from "@/components/fold";
import { ActionForm, Field, Submit } from "@/components/form";
import { HostelChoice } from "@/components/hostel-choice";
import { HubTile, Stage } from "@/components/hub";
import { NoticeList } from "@/components/notice-list";
import { Empty, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb, type DB, type Hostel } from "@/lib/db";
import { longDate, nowIST, plural, todayIST } from "@/lib/format";
import * as h from "@/lib/hostel";
import { isCouncil, isVerified, runsHostel, runsMess, type Viewer } from "@/lib/permissions";
import { ask, leave, rate } from "./actions";
import { timeline } from "@/lib/timeline";
import { Star, StarPicker } from "./stars";
import { Tray } from "./tray";

export const metadata: Metadata = { title: "My hostel" };

export default async function MyHostel({ searchParams }: PageProps<"/hostel">) {
  const v = await getViewer(), db = getDb(), stay = v && h.myStay(db, v), asked = (await searchParams).meal;
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      {v && stay?.status === "in" ? <Inside db={db} v={v} hostel={stay.hostel} until={stay.until} pick={h.MEAL_IDS.find(m => m === asked)} /> : <Outside db={db} v={v} stay={stay} />}
      <Desks db={db} v={v} />
      {isCouncil(v) && <Numbers db={db} v={v!} />}
      <div className="mx-auto max-w-2xl">
        <Section title="Hostel links from the college">
          <ul className="rows">
            <li><a className="font-semibold hover:underline" href={h.FEEDBACK_FORM} target="_blank" rel="noreferrer">Hostel feedback form</a><p className="hint">Goes to the institute, not to your secretary.</p></li>
            <li><a className="font-semibold hover:underline" href={h.COMPLAINTS} target="_blank" rel="noreferrer">Make an official complaint</a><p className="hint">The institute&apos;s own complaint system.</p></li>
          </ul>
        </Section>
      </div>
    </div>
  );
}

/** Everyone who is not a confirmed resident right now. */
function Outside({ db, v, stay }: { db: DB; v: Viewer | null; stay: h.Stay | null }) {
  const hostels = h.allHostels(db), student = isVerified(v) && v.user.kind === "student", waiting = stay?.status === "asked";
  const desk = stay && h.hasSecretary(db, stay.hostel.id);
  return (
    <>
      <div className="mx-auto max-w-2xl">
      <Stage thing="house" title={waiting ? stay.hostel.name : "My hostel"}
        line={waiting ? "Your request is waiting for the mess secretary." : "Mess menu, notices, issues and chat, only for the people who live there."}
        action={!v ? <Link href="/signin?next=/hostel" className="btn">Sign in to join</Link> : waiting && <ActionForm action={leave} quiet><Submit className="btn-line">Take back my request</Submit></ActionForm>} />
        {v && !isVerified(v) && <Section title="Your account comes first"><Empty>You can join a hostel after the student council confirms your account.</Empty></Section>}
        {waiting && <Section title="What happens next"><Empty>{desk
          ? "Meet your mess secretary and show your hostel ID. The menu, notices and chat open here as soon as they confirm you."
          : `${stay.hostel.name} has no secretary on Student Connect yet, so nobody can confirm you. Ask the student council to give someone from your hostel this post.`}</Empty></Section>}
        {student && !waiting && (
          <Section title={stay?.status === "ended" ? "Do you still live there?" : "Join your hostel"}>
            {stay?.status === "ended" && <p className="mb-4">Your stay in {stay.hostel.name} was confirmed till {longDate(stay.until!)}. Ask again to open it for this year.</p>}
            {stay?.status === "declined" && <p className="mb-4">{stay.hostel.name} did not confirm that you live there. If you do, meet the secretary with your hostel ID and ask again.</p>}
            <ActionForm action={ask} className="grid gap-6">
              <HostelChoice hostels={hostels} value={stay?.hostel.id} />
              <Submit className="sm:justify-self-start">Ask to join</Submit>
            </ActionForm>
          </Section>
        )}
        <Section title="Hostels on campus"><details className="card" open={!v}><Summary className="min-h-14 px-5">See all {hostels.length}</Summary>
          <ul className="rows pt-0">{hostels.map(x => <li key={x.id}><Link href={`/hostel/${x.slug}`} className="flex min-h-7 items-center justify-between gap-4 font-semibold hover:underline">{x.name}{x.for_whom !== "unknown" && <span className="hint font-normal">{x.for_whom === "girls" ? "Girls" : "Boys"}</span>}</Link></li>)}</ul></details>
        </Section>
      </div>
    </>
  );
}

function Inside({ db, v, hostel, until, pick }: { db: DB; v: Viewer; hostel: Hostel; until: string | null; pick?: h.Meal }) {
  const week = h.weekMenu(db, v, hostel.id), today = h.weekday(todayIST()), times = h.messTimes(hostel), now = h.mealNow(times), meal = pick ?? now.meal;
  const items = week[today][meal], rated = h.ratingsToday(db, v, hostel.id).find(r => r.meal === meal), from = times[meal]?.[0], started = !from || nowIST().slice(11) >= from;
  const open = h.issues(db, v, hostel.id).filter(i => i.status !== "done").length;
  const { items: recent, next: older } = timeline(db, v, "hostel", { limit: 4 }), notices = recent.flatMap(i => i.notice ?? []), written = week.some(d => Object.keys(d).length > 0);
  return (
    <>
      <div className="mx-auto max-w-2xl">
        <header className="mb-5 md:mb-8"><h1>{hostel.name}</h1></header>
        <nav aria-label="Meals today" className="mb-4 grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">{h.MEAL_IDS.map(m => <Link key={m} href={`/hostel?meal=${m}`} scroll={false} aria-current={m === meal ? "true" : undefined} className="chip px-0 text-[.9375rem] sm:px-5">{h.MEALS[m]}</Link>)}</nav>
        <section aria-labelledby="meal" className="mb-10 md:mb-14">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="meal">{h.MEALS[meal]} today</h2>
            <p className="font-semibold">{meal === now.meal && now.state === "on" && <span className="tag tag-hot mr-2">Serving now</span>}{times[meal] && h.timeText(times[meal])}</p>
          </div>
          {items ? <Tray dishes={h.dishes(items)} /> : <Empty action={runsMess(v, hostel.id) && <Link href={`/hostel/menu?h=${hostel.slug}`} className="btn">Write the menu</Link>}>{written ? `There is no ${h.MEALS[meal].toLowerCase()} on today's menu.` : "Your mess team has not written the menu yet."}</Empty>}
          {hostel.mess_note && <p className="mt-3 max-w-prose">{hostel.mess_note}</p>}
          {items && (started ? (
            <details className="card mt-3 p-2">
              <summary className="flex min-h-11 list-none items-center justify-between gap-3 px-3 [&::-webkit-details-marker]:hidden">
                <span className="font-semibold">{rated?.mine ? "Change your rating" : "Rate this meal"}</span>
                {rated && <span className="flex items-center gap-1.5"><Star size={18} className="fill-current" /><b>{rated.avg}</b><span className="hint">from {plural(rated.n, "person", "people")}</span></span>}
              </summary>
              <ActionForm key={meal} action={rate} className="grid gap-4 p-3">
                <input type="hidden" name="meal" value={meal} />
                <StarPicker value={rated?.mine ?? null} />
                <Field label="Note for the mess team (optional)" name="note" maxLength={200} defaultValue={rated?.note ?? ""} ideas={["Too much oil", "It was cold", "More of this, please"]} hint="They see your stars and note, not your name." />
                <Submit className="sm:justify-self-start">Send rating</Submit>
              </ActionForm>
            </details>
          ) : <p className="hint mt-3">You can rate it once it starts.</p>)}
          {written && <details className="mt-2"><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Menu for the whole week</summary><Week week={week} today={today} /></details>}
        </section>
        <div className="mb-10 grid grid-cols-2 gap-3 md:mb-14 md:gap-4">
          <HubTile href={`/chat/hostel-${hostel.slug}`} thing="chat" title="Hostel chat" line="Only people who live here" />
          <HubTile href="/hostel/issues" thing="flag" title="Issues" line={open ? `${open} open now` : "Tell your secretary what is broken"} />
        </div>
        <Section title="Hostel notices" more={older && <Link href="/hostel/updates" className="link">Older notices</Link>}>{notices.length ? <NoticeList notices={notices} /> : <p className="text-soft">No notices yet. Your secretary posts them here.</p>}</Section>
        <Section title="Your stay">
          <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <p>{until && <>Confirmed till <b>{longDate(until)}</b>. </>}Only you, your secretary and the person who runs Student Connect can see that you live here.</p>
            <span className="flex flex-wrap gap-2"><Link href={`/hostel/${hostel.slug}`} className="btn btn-line btn-small">About the hostel</Link>
              <ActionForm action={leave}><Submit className="btn-danger btn-small" confirm={`Leave ${hostel.name}? The chat, menu and notices close for you.`}>Leave</Submit></ActionForm></span>
          </div>
        </Section>
      </div>
    </>
  );
}

function Week({ week, today }: { week: ReturnType<typeof h.weekMenu>; today: number }) {
  return (
    <ol className="scroller mt-2 items-stretch gap-3">{h.DAYS.map((d, i) => ({ d, i })).sort((a, b) => (a.i - today + 7) % 7 - (b.i - today + 7) % 7).map(({ d, i }) => (
      <li key={d} className="card w-[72%] p-5 sm:w-64">
        <h3>{i === today ? `${d}, today` : d}</h3>
        <dl className="mt-3 grid gap-2.5">{h.MEAL_IDS.map(m => <div key={m}><dt className="hint">{h.MEALS[m]}</dt><dd>{week[i][m] ?? "Not written"}</dd></div>)}</dl>
      </li>
    ))}</ol>
  );
}

/** Doors to the work of this person's own post. */
function Desks({ db, v }: { db: DB; v: Viewer | null }) {
  const desks = v ? h.hostelsFor(db, v, runsMess).slice(0, 1) : [];
  if (!v || !desks.length) return null;
  const x = desks[0], runs = runsHostel(v, x.id), people = runs ? h.waitingToJoin(db, v, x.id).length : 0;
  return (
    <div className="mx-auto max-w-2xl"><Section title="Your hostel work">
      <ul className="rows">
        {runs && <li><Link href={`/hostel/desk?h=${x.slug}`} className="flex items-center justify-between gap-3 font-semibold hover:underline">Secretary&apos;s desk{people > 0 && <span className="tag tag-hot">{people} waiting</span>}</Link><p className="hint">People, issues and the hostel page of {x.name}</p></li>}
        <li><Link href={`/hostel/menu?h=${x.slug}`} className="font-semibold hover:underline">Mess menu and ratings</Link><p className="hint">{x.name}</p></li>
      </ul>
    </Section></div>
  );
}

function Numbers({ db, v }: { db: DB; v: Viewer }) {
  const rows = h.hostelNumbers(db, v), missing = rows.filter(r => !r.secretary).length;
  return (
    <div className="mx-auto max-w-2xl"><Section title="For the council">
      <details className="card p-2">
        <Summary className="min-h-11 px-3">{missing ? `${plural(missing, "hostel has", "hostels have")} no secretary` : "Every hostel has a secretary"}</Summary>
        <div className="overflow-x-auto p-3"><table className="w-full text-left [&_td]:py-2 [&_th]:py-2 [&_th]:font-semibold">
          <caption className="hint mb-2 text-left">Numbers only. Names stay with the hostel&apos;s secretary.</caption>
          <thead><tr><th scope="col">Hostel</th><th scope="col" className="text-right">In</th><th scope="col" className="pl-3 text-right">Waiting</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className="border-t border-line"><th scope="row">{r.name}{!r.secretary && <span className="hint block font-normal">No secretary</span>}</th><td className="text-right tabular-nums">{r.living}</td><td className="text-right tabular-nums">{r.waiting}</td></tr>)}</tbody>
        </table></div>
      </details>
    </Section></div>
  );
}
