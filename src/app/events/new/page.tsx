import type { Metadata } from "next";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { EVENT_KINDS, eventDesks, knownVenues } from "@/lib/events";
import { festNames } from "@/lib/fests";
import { todayIST } from "@/lib/format";
import { EventForm } from "./event-form";

export const metadata: Metadata = { title: "Post an event" };

export default async function NewEvent({ searchParams }: PageProps<"/events/new">) {
  const db = getDb(), desks = eventDesks(db, await requireViewer()), { club, fest } = await searchParams, fests = festNames(db);
  if (!desks.length) return <NoAccess>Club coordinators and the student council can post events. If you want to organise one, talk to a club first.</NoAccess>;
  return <Page title="Post an event"><EventForm desks={desks} start={desks.some(d => d.slug === club) ? String(club) : desks[0].slug} fests={fests} fest={fests.find(f => f.slug === fest)?.slug ?? ""} kinds={EVENT_KINDS} venues={knownVenues(db)} today={todayIST()} /></Page>;
}
