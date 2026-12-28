import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/signin/actions";
import { BranchOptions } from "@/components/branches";
import { ActionForm, Area, Choice, Field, Submit, Switch } from "@/components/form";
import { ClubSwatch, Sculpture, Thing } from "@/components/club";
import { CampusPass } from "@/components/pass";
import { Chevron, Empty, RowLink, Section } from "@/components/ui";
import { PlaceField } from "@/components/place-field";
import { Birthday } from "@/components/when";
import { AUDIENCES, PRIVATE_DETAILS, privacyOf, type Detail } from "@/lib/audience";
import { requireViewer, sessionKey } from "@/lib/auth";
import { dayMonth } from "@/lib/birthdays";
import { circlePeople } from "@/lib/circle";
import { getDb } from "@/lib/db";
import { devices } from "@/lib/devices";
import { clock, plural, postedOn, utcToIST, whoLine, yearBoundary, yearName } from "@/lib/format";
import { LOOKS, lookNow } from "@/lib/look";
import { INTERESTS, STAGES } from "@/lib/options";
import { activeRoles, blockedPeople, branchLocked, canMoveUp, followedClubs, myApplications, myCorrection, postOf, type MyApplication } from "@/lib/people";
import { isVerified } from "@/lib/permissions";
import { palette, studio } from "@/lib/posters";
import { isOn } from "@/lib/sessions";
import { needsTwoStep } from "@/lib/two-step";
import { unblock } from "../people/actions";
import { correct, deleteMe, newPassword, saveDetails, saveProfile, setLook, signOutThere, womenOnly } from "./actions";

export const metadata: Metadata = { title: "Me" };

export default async function Me() {
  const v = await requireViewer(), db = getDb(), { user } = v, look = await lookNow();
  const applications = myApplications(db, v), roles = activeRoles(db, user.id), blocked = blockedPeople(db, v);
  const follows = followedClubs(db, v).filter(c => !roles.some(r => r.slug === c.slug));
  const interests = JSON.parse(user.interests) as string[], locked = branchLocked(v), privacy = privacyOf(user), correction = myCorrection(db, v), circle = circlePeople(db, v).length, here = devices(db, v, (await sessionKey()) ?? "");
  const mine = roles.filter(r => r.slug).map(r => ({ name: r.name!, texture: r.texture! }));
  return (
    <div className="gutter grid grid-cols-1 gap-x-14 pt-2 pb-16 md:pt-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="mb-10 lg:sticky lg:top-28 lg:self-start">
        <h1 className="sr-only">My page</h1>
        <CampusPass name={user.name} line={whoLine(user)} status={roles.find(r => !r.slug)?.title ?? (isVerified(v) ? "Confirmed" : user.email_ok ? "Waiting for a check" : "Email not confirmed")} clubs={mine} />
        {isVerified(v) && <p className="mt-6 text-center"><Link href={`/people/${user.id}`} className="btn btn-line btn-small">See how others see you</Link></p>}
      </div>
      <div className="min-w-0">
      <ul className="rows mb-10"><RowLink href="/me/activity" title="My activity" note="What you started, and who acts next" /><RowLink href="/explore" title="What you can do here" note="Every tool of the app, by what you want to do" /></ul>
      {user.kind === "student" || applications.length > 0 ? (
        <Section title="My applications">
          {applications.length ? <ul className="grid gap-3">{applications.map(a => <li key={a.id}><ApplicationRow a={a} /></li>)}</ul>
            : <Empty action={<Link href="/clubs" className="btn">See open auditions</Link>}>You have not applied to a club yet.</Empty>}
        </Section>
      ) : null}

      <Section title="My clubs">
        {roles.length + follows.length ? (
          <ul className="rows">
            {roles.map((r, i) => r.slug
              ? <ClubRow key={i} club={{ slug: r.slug, name: r.name!, palette: r.palette!, texture: r.texture! }} note={r.title ?? "Member"} />
              : <li key={i} className="flex items-center gap-3.5"><Thing name="stamp" className="size-12" /><span><b className="font-semibold">{postOf(r)}</b><span className="hint block">{r.title}</span></span></li>)}
            {follows.map(c => <ClubRow key={c.slug} club={c} note="Following" />)}
          </ul>
        ) : <Empty action={<Link href="/clubs" className="btn btn-line">See the clubs</Link>}>Follow a club to hear when its auditions open.</Empty>}
      </Section>

      <Section title="About me">
        <ul className="rows">
          <Fold title="Edit profile" note={user.listed ? "People can find you by name" : "You are not in people search"}>
            <ActionForm action={saveProfile} className="grid gap-5">
              <Field label="Full name" name="name" defaultValue={user.name} autoComplete="name" required minLength={2} maxLength={80} readOnly={!!user.verified} hint={user.verified ? "Checked by the student council. If it is wrong, use “Wrong name, branch or year” below." : undefined} />
              <Field label="Headline (optional)" name="headline" defaultValue={user.headline} maxLength={60} hint="A few words, like “Guitar and data structures” or “Engineer at …”." />
              <fieldset><legend className="label">Interests, up to 6</legend>
                <div className="flex flex-wrap gap-2">{INTERESTS.map(i => <label key={i} className="chip bg-wash"><input type="checkbox" name="interests" value={i} defaultChecked={interests.includes(i)} className="sr-only" />{i}</label>)}</div>
              </fieldset>
              <Field label="I can help others with (optional)" name="can_help" defaultValue={user.can_help} maxLength={200} hint="Juniors can find you by this. For example: GATE preparation, first Arduino project, CV checks." />
              <Area label="About you" name="bio" defaultValue={user.bio} maxLength={300} hint="Up to 300 characters. Do not write your phone number or room number here." />
              {user.kind === "student" && (
                <Choice label="Year" name="year" defaultValue={user.year ?? ""} required hint={`This decides which year's chat and notices you see. You can move up one year from ${yearBoundary}.`}>
                  {[1, 2, 3, 4].filter(y => !locked || y === user.year || (y === user.year! + 1 && canMoveUp(db, v))).map(y => <option key={y} value={y}>{yearName(y)}</option>)}
                </Choice>
              )}
              <Choice label="Branch" name="branch" defaultValue={user.branch} required hint={locked ? "Confirmed by the student council. If it is wrong, use “Wrong name, branch or year” below." : undefined}>
                {locked ? <option>{user.branch}</option> : <BranchOptions alumni={user.kind === "alumni"} />}
              </Choice>
              <Switch name="listed" label="Let students find me by name" hint="Confirmed students and alumni can then find you. Your email and phone are never shown." defaultChecked={!!user.listed} />
              <Submit>Save profile</Submit>
            </ActionForm>
          </Fold>
          <Fold id="birthday" title="Birthday" note={user.birthday ? `${dayMonth(user.birthday)}. ${AUDIENCES[privacy.birthday]}` : "Not added"}>
            <ActionForm action={saveDetails} className="grid max-w-md gap-5">
              <div><Birthday value={user.birthday} />
                <p className="hint mt-1">We never ask for the year. Student Connect wishes you even if you keep the day to yourself.</p></div>
              <See detail="birthday" now={privacy.birthday} label="Who can know and wish you?" />
              <Submit className="sm:justify-self-start">Save birthday</Submit>
            </ActionForm>
          </Fold>
          <Fold title="Home city" note={user.city ? `${user.city}. ${AUDIENCES[privacy.city]}` : "Not added"}>
            <ActionForm action={saveDetails} className="grid max-w-md gap-5">
              <PlaceField label="City or town" name="city" defaultValue={user.city} hint="Helps you meet people from home. Only the name of the place, never your address." />
              <See detail="city" now={privacy.city} label="Who can see it?" />
              <Submit className="sm:justify-self-start">Save city</Submit>
            </ActionForm>
          </Fold>
          {!!user.verified && (
            <Fold title={locked ? "Wrong name, branch or year?" : "Wrong name?"} note={correction ? "The council is checking your request" : "Ask the council to correct it"}>
              {correction ? <p>You asked for {[correction.new_name, correction.branch, correction.year && yearName(correction.year).toLowerCase()].filter(Boolean).join(", ")}. You get an alert when the council answers.</p> : (
                <ActionForm action={correct} className="grid max-w-md gap-5">
                  <Field label="Correct name" name="name" defaultValue={user.name} required minLength={2} maxLength={80} />
                  {locked && <><Choice label="Correct branch" name="branch" defaultValue={user.branch} required><BranchOptions /></Choice>
                  <Choice label="Correct year" name="year" defaultValue={user.year ?? ""} required>{[1, 2, 3, 4].map(y => <option key={y} value={y}>{yearName(y)}</option>)}</Choice></>}
                  <Field label="What went wrong?" name="reason" required minLength={5} maxLength={300} ideas={locked ? ["I chose the wrong one when I joined", "My branch was changed by the institute", "Spelling mistake in my name"] : ["Spelling mistake in my name"]} hint="Your chats change with your branch and year, so the council checks this first." />
                  <Submit className="sm:justify-self-start">Ask the council</Submit>
                </ActionForm>
              )}
            </Fold>
          )}
        </ul>
      </Section>

      <div id="privacy" className="scroll-mt-28"><Section title="Privacy">
        <ul className="rows">
          <RowLink href="/circle" title="Close circle" note={circle ? `${plural(circle, "person", "people")}. Only you know who` : "Share things with your closest people only"} />
          <Fold title="Who sees my profile details" note="About me, clubs and interests">
            <ActionForm action={saveDetails} className="grid max-w-md gap-5">
              {(["bio", "clubs", "interests"] as const).map(d => <See key={d} detail={d} now={privacy[d]} label={PRIVATE_DETAILS[d]} />)}
              <p className="hint">Your name, year, branch and any post you hold in a club stay open to confirmed people.</p>
              <Submit className="sm:justify-self-start">Save</Submit>
            </ActionForm>
          </Fold>
          <Fold title="Who can ask to connect" note={ASKS[user.asks_from as keyof typeof ASKS]}>
            <ActionForm action={saveDetails} className="grid max-w-md gap-5">
              <Choice label="Who can ask?" name="asks_from" defaultValue={user.asks_from} hint="You can always ask others yourself.">{Object.entries(ASKS).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</Choice>
              <Submit className="sm:justify-self-start">Save</Submit>
            </ActionForm>
          </Fold>
          {isVerified(v) && (
            <Fold title="Women-only plans" note={{ "": "Off", asked: "The council is checking", yes: "On" }[user.women] ?? "Off"}>
              <p className="mb-4 max-w-prose">Some journeys and outings are only for women. To see and make them, ask the council to confirm you once. Only the council sees that you asked. It never shows on your profile.</p>
              <ActionForm action={womenOnly}>{user.women ? <Submit name="want" value="no" className="btn-line">{user.women === "yes" ? "Turn off" : "Take back my request"}</Submit> : <Submit name="want" value="yes">Ask the council</Submit>}</ActionForm>
            </Fold>
          )}
          <Fold title="Blocked people" note={blocked.length ? blocked.map(p => p.name).join(", ") : "No one"}>
            {blocked.length ? (
              <ul className="grid gap-2">{blocked.map(p => (
                <li key={p.id}><ActionForm action={unblock} quiet className="flex items-center justify-between gap-4">
                  <input type="hidden" name="id" value={p.id} /><span>{p.name}</span><Submit className="btn-line btn-small">Unblock<span className="sr-only"> {p.name}</span></Submit>
                </ActionForm></li>
              ))}</ul>
            ) : <p className="text-soft">You can block someone from a chat message or their profile.</p>}
          </Fold>
        </ul>
      </Section></div>

      <Section title="Account">
        <ul className="rows">
          <li><Label title="Light or dark" note="Only on this device" />
            <form action={setLook} className="segments mt-3 max-w-md">{Object.entries(LOOKS).map(([k, name]) => <button key={k} name="look" value={k} aria-current={k === look || undefined}>{name}</button>)}</form></li>
          <RowLink href="/study?saved=1" title="Saved papers" note="Question papers you kept for later" />
          <Fold title="Change password" note={user.password_hash ? "You will need your current one" : "This sample account has none yet"}>
            <ActionForm action={newPassword} reset className="grid max-w-md gap-4">
              {user.password_hash && <Field label="Current password" name="current" type="password" autoComplete="current-password" required />}
              <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." />
              <Submit>Change password</Submit>
            </ActionForm>
          </Fold>
          {needsTwoStep(v) && <RowLink href="/two-step" title="Two-step sign-in" note={isOn(db, user.id) ? "On. A code from your phone is needed to sign in" : "Off. Your council tools need it"} />}
          <Fold id="devices" title="Where you are signed in" note={here.length > 1 ? `${here.length} devices` : "Only here"}>
            <ul className="grid gap-3">{here.map(d => <li key={d.id} className="flex items-center justify-between gap-4"><Label title={d.device || "A browser"} note={d.here ? "This device" : `Last used ${postedOn(utcToIST(d.seen_at)).toLowerCase()} at ${clock(utcToIST(d.seen_at))}`} />
              {!d.here && <ActionForm action={signOutThere} quiet><input type="hidden" name="which" value={d.id} /><Submit className="btn-line btn-small">Sign out<span className="sr-only"> {d.device}</span></Submit></ActionForm>}</li>)}</ul>
            {here.length > 1 && <ActionForm action={signOutThere} className="mt-4"><input type="hidden" name="which" value="others" /><Submit className="btn-danger" confirm="Sign out everywhere else? This device stays signed in.">Sign out everywhere else</Submit></ActionForm>}
          </Fold>
          <RowLink href="/terms" title="Rules of use" note="What is allowed, and what the council can see" />
          <li><a href="/api/me/export" download className="flex min-h-8 items-center gap-3.5 after:absolute after:inset-0"><Label title="Download my data" note="A file with your profile, messages and applications" /><Chevron /></a></li>
          <li><form action={signOut}><button className="flex min-h-8 w-full items-center text-left after:absolute after:inset-0"><Label title="Sign out" note={user.email} /></button></form></li>
          <Fold title="Delete my account" note="This cannot be undone">
            <p className="mb-4 max-w-prose">Your name, email, phone, birthday, city, applications, clubs, close circle, moments and saved papers are erased, and your chat messages are taken down. Approved question papers you added stay, without your name. Our daily safety copies are erased after 7 days.</p>
            <ActionForm action={deleteMe} className="grid max-w-md gap-4">
              <Field label="Type DELETE to confirm" name="confirm" autoComplete="off" autoCapitalize="characters" required />
              <Submit className="btn-danger">Delete my account</Submit>
            </ActionForm>
          </Fold>
        </ul>
      </Section>
      </div>
    </div>
  );
}

const ASKS = { everyone: "Everyone who can find me", same: "Only people in my branch or clubs", nobody: "No one" };
/** Who may see one detail. The name of the box is what `updateDetails` reads. */
const See = ({ detail, now, label }: { detail: Detail; now: string; label: string }) => (
  <Choice label={label} name={`see_${detail}`} defaultValue={now}>{Object.entries(AUDIENCES).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</Choice>
);

const ClubRow = ({ club, note }: { club: { slug: string; name: string; palette: string; texture: string }; note: string }) => <RowLink href={`/clubs/${club.slug}`} title={club.name} note={note} picture={<ClubSwatch club={club} />} />;

const Label = ({ title, note }: { title: string; note: string }) => <span className="min-w-0 flex-1"><b className="font-semibold">{title}</b><span className="hint block wrap-anywhere">{note}</span></span>;
const Fold = ({ id, title, note, children }: { id?: string; title: string; note: string; children: ReactNode }) => (
  <li><details id={id} className="group scroll-mt-28">
    <summary className="-mx-4.5 -my-3.5 flex min-h-15 list-none items-center gap-3.5 px-4.5 py-3.5 [&::-webkit-details-marker]:hidden"><Label title={title} note={note} /><Chevron /></summary>
    <div className="pt-5 pb-3">{children}</div>
  </details></li>
);

/** An application as a small pass. Everything about it, such as the time and withdrawing, is one tap away. */
function ApplicationRow({ a }: { a: MyApplication }) {
  return (
    <Link href={`/clubs/${a.slug}/apply?a=${a.audition_id}`} className="tile flex min-h-32 items-center px-5 py-4" style={{ ...studio(a.palette), color: palette(a.palette).fg }}>
      <div className="relative z-10 max-w-[64%]"><h3 className="display text-2xl/7 font-bold tracking-tight">{a.club}</h3><p>{a.role}</p><p className="mt-2 font-semibold">{a.stage === "audition" && a.slot ? a.slot : a.stage === "shortlisted" ? "You are invited" : STAGES[a.stage]}</p></div>
      <Sculpture club={a} className="absolute -top-6 -right-5 size-44 object-contain" sizes="11rem" />
    </Link>
  );
}
