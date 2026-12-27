import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { DayLeaf } from "@/components/event-list";
import { ActionForm, Submit } from "@/components/form";
import { Stage } from "@/components/hub";
import { Empty, Page, Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { comingBirthdays, dayMonth, WISHES, wishesForMe, type Birthday } from "@/lib/birthdays";
import { getDb } from "@/lib/db";
import { addDays, inDays, longDate, plural, todayIST, whoLine } from "@/lib/format";
import { isVerified } from "@/lib/permissions";
import { sendWish } from "./actions";

export const metadata: Metadata = { title: "Birthdays" };
const DAYS = 30;

export default async function Birthdays() {
  const v = await getViewer();
  if (!isVerified(v)) return (
    <Page title="Birthdays"><Empty action={!v && <Link href="/signin" className="btn">Sign in</Link>}>
      {v ? "Birthdays open after the student council confirms your account." : "Sign in to see whose day it is and send a wish."}
    </Empty></Page>
  );
  const db = getDb(), today = todayIST(), all = comingBirthdays(db, v, DAYS), now = all.filter(p => p.day === today), soon = all.filter(p => p.day !== today), mine = wishesForMe(db, v);
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="cake" title="Birthdays" line={now.length ? `${now.length === 1 ? now[0].name : plural(now.length, "person", "people")} today. Make their day.` : "No one today. See who is next."} />

      {mine && (
        <Section title="Today is your day">
          {mine.length ? <><p className="mb-4 text-lg">{plural(mine.length, "person", "people")} wished you.</p>
            <ul className="scroller gap-3">{mine.map(p => <li key={p.id} className="w-21"><Link href={`/people/${p.id}`} className="grid justify-items-center gap-1.5 text-center text-[.8125rem]/4 font-medium"><Avatar id={p.id} name={p.name} size={64} />{p.name}</Link></li>)}</ul></>
            : <p className="card p-5">Happy birthday from Student Connect. Wishes from people show up here.</p>}
        </Section>
      )}

      {now.length > 0 && <Section title="Today"><ul className="grid gap-3 md:grid-cols-2">{now.map(p => <li key={p.id}><Today p={p} /></li>)}</ul></Section>}

      <Section title={`Next ${DAYS} days`}>
        {soon.length ? <>
          <Candles lit={new Set(all.map(p => p.day))} today={today} />
          <ul className="rows">{soon.map(p => (
            <li key={p.id} className="relative flex items-center gap-3.5">
              <DayLeaf day={p.day} />
              <span className="min-w-0 flex-1"><Link href={`/people/${p.id}`} className="font-semibold after:absolute after:inset-0">{p.name}</Link><span className="hint block">{inDays(p.day)}. {whoLine(p)}</span></span>
              <Avatar id={p.id} name={p.name} />
            </li>
          ))}</ul>
        </> : <Empty>No one who shares their birthday with you has one in the next {DAYS} days.</Empty>}
      </Section>

      <p className="hint max-w-prose">{v.user.birthday ? <>Your birthday is {dayMonth(v.user.birthday)}. </> : "You have not added your birthday. "}You see only people who chose to show you theirs. <Link href="/me#birthday" className="link">{v.user.birthday ? "Change who sees yours" : "Add yours"}</Link></p>
    </div>
  );
}

/** One card for the person of the day, with ready wishes to tap. */
const Today = ({ p }: { p: Birthday }) => (
  <article className="card p-5 md:p-6">
    <Link href={`/people/${p.id}`} className="flex items-center gap-4"><Avatar id={p.id} name={p.name} size={72} /><span><b className="display text-2xl/7 font-bold tracking-tight">{p.name}</b><span className="hint block">{whoLine(p)}</span></span></Link>
    {p.wished ? <p className="mt-5 font-semibold text-good">You wished {p.name.split(" ")[0]} today.</p> : (
      <ActionForm action={sendWish} className="mt-5">
        <input type="hidden" name="id" value={p.id} />
        <div role="group" aria-label={`Wish ${p.name}`} className="flex flex-wrap gap-2">{WISHES.map((w, i) => <Submit key={w} name="text" value={w} className={`btn-small ${i ? "btn-line" : ""}`}>{w}</Submit>)}</div>
      </ActionForm>
    )}
  </article>
);

/** The next days as a row of candles. A day with a birthday is lit. The list below says the same in words. */
const Candles = ({ lit, today }: { lit: Set<string>; today: string }) => (
  <div aria-hidden className="tile mb-3 flex h-28 items-end justify-between bg-paper px-5 pb-0 md:px-8">
    {Array.from({ length: DAYS + 1 }, (_, i) => addDays(today, i)).map((d, i) => (
      <span key={d} title={longDate(d)} className="grid w-[2%] min-w-1 justify-items-center">
        {lit.has(d) && <span className="mb-1 size-3 rounded-[50%_50%_50%_0] bg-[#ffab1a] [rotate:135deg] [animation:rise_.6s_var(--ease-spring)_backwards]" style={{ animationDelay: `${i * 25}ms` }} />}
        <span className={`w-full rounded-t-full ${lit.has(d) ? "h-14 bg-hot" : "h-7 bg-wash"}`} />
      </span>
    ))}
  </div>
);
