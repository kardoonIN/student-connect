import type { Metadata } from "next";
import { startOuting } from "@/app/journeys/actions";
import { OutingBasics, PlanExtras, Sharing } from "@/app/journeys/plan-fields";
import { Summary } from "@/components/fold";
import { ActionForm, Submit } from "@/components/form";
import { OutingArt } from "@/components/plan";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { canStartPlan } from "@/lib/permissions";
import { OUTINGS, type OutingType } from "@/lib/plans";
import { KindAndTitle } from "./kind-title";

export const metadata: Metadata = { title: "Start an outing" };

const IDEAS: Record<OutingType, string[]> = {
  movie: ["Movie this weekend", "Late show after classes"], concert: ["Going to a concert, join me", "Live music this weekend"], food: ["Dinner after classes", "Trying a new food place"],
  trip: ["One-day trip on Sunday", "A trek this month"], match: ["Watching the match together", "Going to the stadium"], exhibition: ["Visiting an exhibition", "Book fair this weekend"],
  walk: ["Temple visit in the morning", "Evening walk and tea"], other: [],
};

export default async function NewOuting({ searchParams }: PageProps<"/outings/new">) {
  const v = await requireViewer(), q = await searchParams, type = typeof q.type === "string" && Object.hasOwn(OUTINGS, q.type) ? q.type : "movie";
  if (!canStartPlan(v)) return <NoAccess>You can start an outing after the student council confirms your account.</NoAccess>;
  return (
    <Page title="Start an outing" intro="Say where and when. Others join, and a chat opens by itself.">
      <ActionForm action={startOuting} className="grid gap-6">
        <KindAndTitle start={type} kinds={Object.entries(OUTINGS).map(([id, name]) => ({ id, name, art: <OutingArt type={id} className="size-14 object-contain" />, ideas: IDEAS[id as OutingType] }))} />
        <OutingBasics date={typeof q.date === "string" ? q.date : undefined} />
        <Sharing v={v} join="open" />
        <details className="rounded-inner bg-wash px-4 py-2"><Summary>Meeting point, places and a note</Summary><div className="grid gap-6 pt-2 pb-4"><PlanExtras /></div></details>
        <Submit className="min-h-14 text-lg">Start the outing</Submit>
        <p className="hint -mt-3">Everyone pays for themselves. No money goes through the app.</p>
      </ActionForm>
    </Page>
  );
}
