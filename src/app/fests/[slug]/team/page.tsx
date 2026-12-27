import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { alertOf } from "@/lib/fest-day";
import { AREAS, festBySlug, festState, helpers, type Helper } from "@/lib/fests";
import { plural, whoLine } from "@/lib/format";
import { festPassCount } from "@/lib/passes";
import { canRunFest, canRunMatches } from "@/lib/permissions";
import { answer, edit, message, openPasses } from "../../actions";

export const metadata: Metadata = { title: "Fest team" };

export default async function Team({ params }: PageProps<"/fests/[slug]/team">) {
  const db = getDb(), v = await requireViewer(), f = festBySlug(db, (await params).slug);
  if (!f) notFound();
  if (!canRunFest(v, f)) return <NoAccess>Only the council team of this fest can open this page.</NoAccess>;
  const list = helpers(db, v, f), asked = list.filter(h => h.status === "asked"), team = list.filter(h => h.status === "in");
  const areas = (Object.keys(AREAS) as Helper["area"][]).filter(a => team.some(h => h.area === a));
  const dated = festState(f) !== "none", { taken, used } = festPassCount(db, v, f);
  const Answer = ({ h, yes }: { h: Helper; yes?: boolean }) => (
    <ActionForm action={answer} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={f.id} /><input type="hidden" name="person" value={h.id} />
      {yes && <Submit name="answer" value="yes" className="btn-small">Accept<span className="sr-only"> {h.name}</span></Submit>}
      <Submit name="answer" value="no" className="btn-danger btn-small" confirm={yes ? undefined : `Take ${h.name} off the team? They are told.`}>{yes ? "Decline" : "Take off"}<span className="sr-only"> {h.name}</span></Submit></ActionForm>
  );
  return (
    <Page mark={f} title={f.name} intro="Team page" action={<Link href={`/fests/${f.slug}`} className="link inline-flex min-h-11 items-center">See the fest page</Link>}>
      {dated && <Section title="Message for today">
        <ActionForm action={message} key={f.alert_at} className="grid gap-4"><input type="hidden" name="id" value={f.id} />
          <Area label="What should everyone know now?" name="text" rows={2} maxLength={160} defaultValue={alertOf(f) ?? ""} ideas={["The venue has changed: ", "This starts 30 minutes late: "]} hint="It stands on the fest page and on Home until midnight. Pass holders, volunteers and people who are going get an alert." />
          <div className="flex flex-wrap gap-2.5"><Submit>Send message</Submit></div></ActionForm>
        {alertOf(f) && <ActionForm action={message} className="mt-3"><input type="hidden" name="id" value={f.id} /><Submit className="btn-line btn-small">Take the message down</Submit></ActionForm>}
      </Section>}
      <Section title={asked.length ? `Offers to help (${asked.length})` : "Offers to help"}>{asked.length ? <ul className="grid gap-3">{asked.map(h => (
        <li key={h.id} className="card p-5"><div className="flex items-center gap-3.5"><Avatar id={h.id} name={h.name} size={52} /><div className="min-w-0"><h3><Link href={`/people/${h.id}`} className="hover:underline">{h.name}</Link></h3><p className="hint">{whoLine(h)}</p></div></div>
          <p className="mt-3"><b>{AREAS[h.area]}</b>{h.note && <span className="block wrap-anywhere">{h.note}</span>}</p><div className="mt-3"><Answer h={h} yes /></div></li>
      ))}</ul> : <Empty>No new offers. Students can offer help on the fest&apos;s page.</Empty>}</Section>
      {team.length > 0 && <Section title={`Volunteers (${team.length})`}>{areas.map(a => (
        <details key={a} className="card mb-2 p-2"><summary className="flex min-h-11 list-none items-center justify-between px-3 font-semibold [&::-webkit-details-marker]:hidden">{AREAS[a]}<span className="tag">{team.filter(h => h.area === a).length}</span></summary>
          <ul className="divide-y divide-line px-3">{team.filter(h => h.area === a).map(h => <li key={h.id} className="flex flex-wrap items-center gap-3 py-3"><Avatar id={h.id} name={h.name} size={44} /><div className="min-w-0 flex-1"><Link href={`/people/${h.id}`} className="font-semibold hover:underline">{h.name}</Link><p className="hint">{whoLine(h)}</p></div><Answer h={h} /></li>)}</ul></details>
      ))}</Section>}
      <Section title="Passes"><div className="card grid gap-4 p-5 md:p-7">
        <p className="max-w-prose">{f.passes ? <><b>Passes are open.</b> {plural(taken, "pass", "passes")} taken, {used} checked.</> : dated ? "Open passes and every confirmed student and alumni can take one." : "Add the dates of the fest below, and then you can open passes."} Each pass works once, on a fest day. Only this team and the volunteers for {AREAS.registration.toLowerCase()} can check them.</p>
        {(dated || !!f.passes) && <div className="flex flex-wrap items-start gap-2.5">{!!f.passes && <Link href={`/fests/${f.slug}/scan`} className="btn">Check passes</Link>}
          <ActionForm action={openPasses}><input type="hidden" name="id" value={f.id} /><Submit name="on" value={f.passes ? "0" : "1"} className={f.passes ? "btn-line" : ""}>{f.passes ? "Close passes" : "Open passes"}</Submit></ActionForm></div>}
      </div></Section>
      <Section title="Programme"><ul className="rows">
        <li><Link className="font-semibold hover:underline" href={`/events/new?fest=${f.slug}`}>Add an event</Link></li>
        {canRunMatches(v) && <li><Link className="font-semibold hover:underline" href={`/sports/new?fest=${f.slug}`}>Add a match</Link></li>}
      </ul></Section>
      <Section title="Fest page">
        <ActionForm action={edit} className="grid gap-6"><input type="hidden" name="id" value={f.id} />
          <div><div className="fields"><Field label="First day" name="starts_on" type="date" defaultValue={f.starts_on ?? ""} /><Field label="Last day" name="ends_on" type="date" defaultValue={f.ends_on ?? ""} /></div>
            <p className="hint mt-2">Leave both empty until the dates are final. The page then says &quot;Dates to be announced&quot;.</p></div>
          <Field label="One line about it" name="tagline" maxLength={80} defaultValue={f.tagline} />
          <Area label="About" name="about" maxLength={2000} rows={5} defaultValue={f.about} />
          <Field label="Website (optional)" name="website" type="url" maxLength={200} defaultValue={f.website} />
          <Field label="Instagram link (optional)" name="instagram" type="url" maxLength={200} defaultValue={f.instagram} />
          <Submit className="sm:justify-self-start">Save fest page</Submit>
        </ActionForm>
      </Section>
    </Page>
  );
}
