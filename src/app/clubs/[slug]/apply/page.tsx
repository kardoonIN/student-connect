import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Empty, Page } from "@/components/ui";
import { answersOf, auditionById, formOf, list, myApplication, roundsOf, slotsForMe } from "@/lib/auditions";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { whyCannotApply } from "@/lib/permissions";
import { ApplyForm } from "./apply-form";
import { AuditionPass } from "./pass";

export const metadata: Metadata = { title: "Audition" };

export default async function Apply({ params, searchParams }: PageProps<"/clubs/[slug]/apply">) {
  const { slug } = await params, search = await searchParams, v = await getViewer(), db = getDb();
  if (!search.a) redirect(`/clubs/${slug}`);
  const a = auditionById(db, Number(search.a));
  if (!a || a.slug !== slug) notFound();
  const mine = v ? myApplication(db, v.user.id, a.id) : undefined, active = mine && mine.stage !== "withdrawn" ? mine : undefined;
  const change = active?.stage === "applied" && !whyCannotApply(v, a), why = change ? null : whyCannotApply(v, a, mine);
  if (v && active && !(search.edit && change)) return <AuditionPass a={a} mine={active} slots={slotsForMe(db, v, a.id)} canChange={change} />;
  if (!v || why) return (
    <Page mark={a} title={`Apply to ${a.club}`}>
      <Empty action={<div className="flex flex-wrap gap-3">{!v && <Link href={`/signin?next=${encodeURIComponent(`/clubs/${slug}/apply?a=${a.id}`)}`} className="btn">Sign in</Link>}<Link href={`/clubs/${slug}`} className="btn btn-line">Back to {a.club}</Link></div>}>{why}</Empty>
    </Page>
  );
  return <ApplyForm who={`${v.user.name}, ${whoLine(v.user)}`} club={{ name: a.club, slug, palette: a.palette, texture: a.texture }}
    a={{ id: a.id, title: a.title, about: a.about, prepare: a.prepare, roles: list(a.roles), form: formOf(a), rounds: roundsOf(a), closes_on: a.closes_on, results_on: a.results_on }}
    initial={active && { role: active.role, role2: active.role2, answers: answersOf(active) }} />;
}
