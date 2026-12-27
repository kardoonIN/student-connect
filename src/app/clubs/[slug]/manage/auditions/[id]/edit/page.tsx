import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { NoAccess, Page } from "@/components/ui";
import { deskAudition, formOf, list, roundsOf } from "@/lib/auditions";
import { one } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { canRunAuditions } from "@/lib/permissions";
import { desk } from "../../../load";
import { setOpen } from "../../actions";
import { Builder } from "../../builder";

export const metadata: Metadata = { title: "Edit audition" };

export default async function EditAudition({ params }: PageProps<"/clubs/[slug]/manage/auditions/[id]/edit">) {
  const { slug, v, db, club } = await desk(params), id = Number((await params).id);
  if (!canRunAuditions(v, club.id)) return <NoAccess>Only the audition team of {club.name} can open this.</NoAccess>;
  if (!one(db, "select 1 from auditions where id = ? and club_id = ?", id, club.id)) notFound();
  const a = deskAudition(db, v, id), locked = !a.draft && !!one(db, "select 1 from applications where audition_id = ?", id);
  return (
    <Page mark={club} wide title={a.draft ? "Finish your draft" : "Edit audition"} intro={a.draft ? "Nobody sees it until you open it." : a.title}
      action={a.draft ? <ActionForm action={setOpen} quiet><input type="hidden" name="id" value={id} /><input type="hidden" name="club" value={slug} /><Submit className="btn-danger" confirm="Delete this draft?">Delete draft</Submit></ActionForm> : undefined}>
      <Builder today={todayIST()} live={!a.draft} locked={locked} club={{ name: club.name, slug, palette: club.palette, texture: club.texture }} start={{
        id, club: club.id, title: a.title, about: a.about, prepare: a.prepare, roles: list(a.roles), form: formOf(a), rounds: roundsOf(a), criteria: list(a.criteria),
        years: JSON.parse(a.years), places: a.places, closes_on: a.closes_on, results_on: a.results_on,
      }} />
    </Page>
  );
}
