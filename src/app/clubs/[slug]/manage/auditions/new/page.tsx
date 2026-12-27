import type { Metadata } from "next";
import Link from "next/link";
import { NoAccess, Page } from "@/components/ui";
import { complete, TEMPLATES, templateFor } from "@/lib/audition-kit";
import { addDays, todayIST } from "@/lib/format";
import { canRunAuditions } from "@/lib/permissions";
import { desk } from "../../load";
import { Builder, Templates } from "../builder";

export const metadata: Metadata = { title: "New audition" };

export default async function NewAudition({ params, searchParams }: PageProps<"/clubs/[slug]/manage/auditions/new">) {
  const { slug, v, club } = await desk(params), { from } = await searchParams, at = `/clubs/${slug}/manage/auditions/new`;
  if (!canRunAuditions(v, club.id)) return <NoAccess>Only the audition team of {club.name} can open this.</NoAccess>;
  const t = TEMPLATES.find(t => t.id === from), today = todayIST();
  if (!t && from !== "empty") return (
    <Page mark={club} title="Start from a ready form" intro="Each one comes with roles, questions, rounds and marking points. You can change all of it.">
      <Templates first={templateFor(club)} base={at} pick={<p className="mt-6 text-center"><Link href={`${at}?from=empty`} className="btn btn-line">Start with an empty form</Link></p>} />
    </Page>
  );
  return (
    <Page mark={club} wide title="New audition" intro="Nobody sees it until you open it.">
      <Builder today={today} club={{ name: club.name, slug, palette: club.palette, texture: club.texture }} start={{
        club: club.id, title: t?.title ?? "", about: t?.about ?? "", prepare: t?.prepare ?? "", roles: t?.roles ?? ["Member"], form: (t?.form ?? []).map((q, i) => complete(q, `q${i + 1}`)),
        rounds: t?.rounds ?? [{ name: "Audition", about: "" }], criteria: t?.criteria ?? ["Skill", "Interest"], years: [], places: null, closes_on: addDays(today, 10), results_on: "",
      }} />
    </Page>
  );
}
