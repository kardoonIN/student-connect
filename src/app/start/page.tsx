import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { saveDetails } from "@/app/me/actions";
import { ask } from "@/app/hostel/actions";
import { ClubSwatch, type ThingName } from "@/components/club";
import { PlaceField } from "@/components/place-field";
import { ActionForm, Choice, Submit } from "@/components/form";
import { HostelChoice } from "@/components/hostel-choice";
import { Empty, NoAccess, Page } from "@/components/ui";
import { AUDIENCES, privacyOf } from "@/lib/audience";
import { requireViewer } from "@/lib/auth";
import { clubsForMe } from "@/lib/clubs";
import { getDb, type DB } from "@/lib/db";
import { plural } from "@/lib/format";
import { guide, type Step } from "@/lib/guide";
import { allHostels } from "@/lib/hostel";
import { INTERESTS } from "@/lib/options";
import type { Viewer } from "@/lib/permissions";
import { follow, like, meet, skip } from "./actions";

export const metadata: Metadata = { title: "Get started" };

type View = { title: string; intro: string; thing: ThingName; skip: string; body: (db: DB, v: Viewer) => ReactNode };
const VIEWS: Record<Step, View> = {
  interests: { title: "What do you like?", intro: "Choose up to 6. We use them to suggest clubs and people.", thing: "team", skip: "Skip", body: Likes },
  city: { title: "Where is home?", intro: "Find people from your city, and company for the train.", thing: "train", skip: "Skip", body: City },
  clubs: { title: "Follow a few clubs", intro: "You hear first when their auditions open.", thing: "ticket", skip: "Skip", body: Clubs },
  hostel: { title: "Do you live in a hostel?", intro: "The mess menu, notices and hostel chat open once your mess secretary confirms you.", thing: "house", skip: "I don't live in a hostel", body: Hostel },
  class: { title: "Say hello to your class", intro: "Only people of your branch and year are in this chat.", thing: "chat", skip: "Later", body: () => <ActionForm action={meet} quiet><Submit className="min-h-14 w-full text-lg">Open the chat</Submit></ActionForm> },
};

/** One question at a time. Saving or skipping one brings the next. */
export default async function Start() {
  const v = await requireViewer(), db = getDb(), { steps, next, count, waiting } = guide(db, v);
  if (v.user.suspended) return <NoAccess>Your account is suspended. Please speak to the student council.</NoAccess>;
  if (!next) return (
    <Page mark={waiting ? "stamp" : "cap"} title={waiting ? "That is all for now" : "You are all set"}>
      <Empty action={<Link href="/" className="btn">Go to Home</Link>}>
        {waiting ? "The student council checks your account next. Then your hostel and your class open here." : "You can change any of this on your own page."}
      </Empty>
    </Page>
  );
  const alumni = v.user.kind === "alumni" && next === "class", view = VIEWS[next];
  return (
    <Page mark={view.thing} title={alumni ? "Meet other alumni" : view.title} intro={alumni ? "Alumni and students talk here." : view.intro}>
      <div className="mb-6 flex items-center gap-4">
        <span aria-hidden className="grid flex-1 auto-cols-fr grid-flow-col gap-1.5">{steps.map(s => <span key={s.key} className={`h-1.5 rounded-full bg-ink ${s.done ? "" : "opacity-15"}`} />)}</span>
        <p role="status" className="hint shrink-0">{count} of {plural(steps.length, "step")} done</p>
      </div>
      {/* The key drops the message of the step before. */}
      <section key={next} >{view.body(db, v)}</section>
      <div key={next + "-skip"} className="mt-4 flex flex-wrap items-start justify-between gap-3 px-1">
        <Skip step={next}>{view.skip}</Skip><Skip step="all">Hide this guide</Skip>
      </div>
    </Page>
  );
}
const Skip = ({ step, children }: { step: string; children: ReactNode }) => <ActionForm action={skip} quiet><input type="hidden" name="step" value={step} /><Submit className="btn-line btn-small">{children}</Submit></ActionForm>;
const Next = () => <Submit className="min-h-14 w-full text-lg">Save and go on</Submit>;

function Likes() {
  return (
    <ActionForm action={like} quiet className="grid gap-6">
      <fieldset><legend className="sr-only">Interests, up to 6</legend>
        <div className="flex flex-wrap gap-2">{INTERESTS.map(i => <label key={i} className="chip bg-wash"><input type="checkbox" name="interests" value={i} className="sr-only" />{i}</label>)}</div>
      </fieldset><Next />
    </ActionForm>
  );
}
function City(_: DB, v: Viewer) {
  return (
    <ActionForm action={saveDetails} quiet className="grid gap-6">
      <PlaceField label="City or town" name="city" required hint="Only the name of the place, never your address." />
      <Choice label="Who can see it?" name="see_city" defaultValue={privacyOf(v.user).city} hint="People from your city find you only if you let them see it.">{Object.entries(AUDIENCES).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</Choice><Next />
    </ActionForm>
  );
}
function Clubs(db: DB, v: Viewer) {
  const { open, picked, all } = clubsForMe(db, v), first = [...open, ...picked], ids = new Set(first.map(c => c.id));
  return (
    <ActionForm action={follow} quiet className="grid gap-6">
      <fieldset><legend className="sr-only">Clubs</legend>
        <div className="grid gap-1 sm:grid-cols-2">{[...first, ...all.filter(c => !ids.has(c.id))].slice(0, 10).map(c => (
          <label key={c.id} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-inner p-2 has-checked:bg-wash has-focus-visible:outline-2">
            <ClubSwatch club={c} /><span className="min-w-0 flex-1"><b className="font-semibold">{c.name}</b>{(c.closes || ("why" in c && c.why)) && <span className="hint block">{c.closes ? "Auditions are open" : c.why}</span>}</span>
            <input type="checkbox" name="club" value={c.id} className="size-6 shrink-0" />
          </label>
        ))}</div>
      </fieldset><Next />
    </ActionForm>
  );
}
function Hostel(db: DB) {
  return <ActionForm action={ask} quiet className="grid gap-6"><HostelChoice hostels={allHostels(db)} /><Submit className="min-h-14 w-full text-lg">Ask to join</Submit></ActionForm>;
}
