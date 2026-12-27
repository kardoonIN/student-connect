import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEditEvent, canSeeEvent, EVENT_KINDS, getEvent, knownVenues, waitingChange } from "@/lib/events";
import { festNames } from "@/lib/fests";
import { todayIST } from "@/lib/format";
import { headsWing } from "@/lib/permissions";
import { EventForm } from "../../new/event-form";

export const metadata: Metadata = { title: "Change event" };

export default async function ChangeEvent({ params }: PageProps<"/events/[id]/edit">) {
  const v = await requireViewer(), db = getDb(), id = Number((await params).id), e = Number.isInteger(id) ? getEvent(db, id, v.user.id) : undefined;
  if (!e || !canSeeEvent(v, e)) notFound();
  if (!canEditEvent(v, e)) return <NoAccess>Only the organisers can change an event, and only until it starts.</NoAccess>;
  const change = waitingChange(e), now = change ?? e, fests = festNames(db);
  return (
    <Page title="Change event" intro={change ? "A change is already with the council. What you save here replaces it." : e.title}>
      <EventForm desks={[{ slug: "", name: "", live: headsWing(v, e.wing) }]} start="" fests={fests} fest={fests.find(f => f.id === now.fest_id)?.slug ?? ""} kinds={EVENT_KINDS} venues={knownVenues(db)} today={todayIST()}
        event={{ id, open: e.status === "approved", back: e.status === "rejected", title: now.title, about: now.about, venue: now.venue, starts_at: now.starts_at, ends_at: now.ends_at, kind: now.kind, places: now.places, fest_id: now.fest_id }} />
    </Page>
  );
}
