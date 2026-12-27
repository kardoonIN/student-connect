import type { Metadata } from "next";
import { Summary } from "@/components/fold";
import { ActionForm, Submit } from "@/components/form";
import { NoAccess, Page } from "@/components/ui";
import { PlaceField } from "@/components/place-field";
import { requireViewer } from "@/lib/auth";
import { canStartPlan } from "@/lib/permissions";
import { DIRECTIONS } from "@/lib/plans";
import { shareJourney } from "../actions";
import { Chips, JourneyBasics, PlanExtras, Sharing } from "../plan-fields";

export const metadata: Metadata = { title: "Share your journey" };

export default async function NewJourney({ searchParams }: PageProps<"/journeys/new">) {
  const v = await requireViewer(), q = await searchParams, city = typeof q.city === "string" ? q.city.slice(0, 90) : v.user.city;
  if (!canStartPlan(v)) return <NoAccess>You can share a journey after the student council confirms your account.</NoAccess>;
  return (
    <Page title="Share your journey" intro="Others going the same way can join you. A chat for the trip opens by itself.">
      <ActionForm action={shareJourney} draft="journey" className="grid gap-6">
        <Chips label="Which way?" name="type" options={{ home: `${DIRECTIONS.home}, from Nagpur`, back: `${DIRECTIONS.back}, to Nagpur` }} value={q.way === "back" ? "back" : "home"} />
        <PlaceField label="The other city" name="city" required minLength={2} defaultValue={city} placeholder="Kanpur" />
        <JourneyBasics />
        <Sharing v={v} join="ask" />
        <details className="rounded-inner bg-wash px-4 py-2"><Summary>Meeting point, places and a note</Summary><div className="grid gap-6 pt-2 pb-4"><PlanExtras /></div></details>
        <Submit className="min-h-14 text-lg">Share the journey</Submit>
        <p className="hint -mt-3">This does not book a ticket. You book your own, and no money goes through the app.</p>
      </ActionForm>
    </Page>
  );
}
