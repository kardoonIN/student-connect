import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { canStartTeam } from "@/lib/permissions";
import { needPlayers, start } from "../actions";
import { TeamFields } from "../team-fields";

export const metadata: Metadata = { title: "Start a team" };

export default async function NewTeam({ searchParams }: PageProps<"/team-up/new">) {
  if (!canStartTeam(await requireViewer())) return <NoAccess>You can start a team after the student council confirms your account.</NoAccess>;
  if ((await searchParams).today) return (
    <Page title="Players for today" intro="Four quick answers. People ask to join, and you accept them.">
      <ActionForm action={needPlayers} className="grid gap-6">
        <Field label="Which game?" name="game" required minLength={2} maxLength={30} autoComplete="off" ideas={["Cricket", "Football", "Badminton", "Volleyball", "Basketball", "Table tennis"]} />
        <div className="fields">
          <Field stepper={1} label="Players you need" name="places" type="number" inputMode="numeric" min={1} max={20} defaultValue={2} required />
          <Field label="Time today" name="time" type="time" required />
        </div>
        <Field label="Where?" name="place" required minLength={2} maxLength={80} autoComplete="off" />
        <Submit className="min-h-14 text-lg">Ask for players</Submit>
        <p className="hint -mt-3">It closes by itself at the end of today. For another day, <Link href="/team-up/new" className="link">start a team</Link>.</p>
      </ActionForm>
    </Page>
  );
  return (
    <Page title="Start a team" intro="Others ask to join, and you choose who gets in. A group chat for the team opens by itself.">
      <ActionForm action={start} draft="team" className="grid gap-6"><TeamFields /><Submit className="min-h-14 text-lg">Start the team</Submit></ActionForm>
    </Page>
  );
}
