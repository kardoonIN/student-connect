import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Stage } from "@/components/hub";
import { Section } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { facilities, hasCommittee, hasSecretary, hostelBySlug, myStay } from "@/lib/hostel";
import { isVerified, livesIn } from "@/lib/permissions";
import { ask } from "../actions";

/** Hostels whose page on the college website describes a mess committee. */

export async function generateMetadata({ params }: PageProps<"/hostel/[slug]">): Promise<Metadata> {
  return { title: hostelBySlug(getDb(), (await params).slug)?.name ?? "Hostel" };
}

/** Public facts from the hostels table only. Nothing here says who lives in the hostel. */
export default async function HostelPage({ params }: PageProps<"/hostel/[slug]">) {
  const db = getDb(), v = await getViewer(), h = hostelBySlug(db, (await params).slug);
  if (!h) notFound();
  const stay = v && myStay(db, v), free = isVerified(v) && v.user.kind === "student" && stay?.status !== "in" && !(stay?.status === "asked" && stay.hostel.id === h.id), has = facilities(h.slug);
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <Stage thing="house" title={h.name} line={h.for_whom === "girls" ? "A hostel for girls" : h.for_whom === "boys" ? "A hostel for boys" : "Who lives here is not confirmed yet"}
        action={livesIn(v, h.id) ? <Link href="/hostel" className="btn">Open my hostel</Link>
          : free ? <ActionForm action={ask}><input type="hidden" name="id" value={h.id} /><Submit confirm={stay?.status === "asked" ? `This takes back your request to ${stay.hostel.name}.` : undefined}>I live here</Submit></ActionForm>
          : !v ? <Link href={`/signin?next=/hostel/${h.slug}`} className="btn">Sign in to join</Link> : stay && <Link href="/hostel" className="btn btn-line">My hostel</Link>} />
      <div className="mx-auto max-w-2xl">
        {has && <Section title="What it has">
          <p className="max-w-prose text-lg font-semibold">{has}.</p>
          {hasCommittee(h.slug) && <p className="mt-3 max-w-prose">A mess committee works with the mess manager, under the warden. It looks after food quality, taste and hygiene.</p>}
          <p className="hint mt-3">From the college website. Not checked by the hostel yet.</p>
        </Section>}
        <Section title="About">{h.about ? <p className="max-w-prose whitespace-pre-line">{h.about}</p> : <p className="text-soft">The hostel has not written this yet.</p>}</Section>
        <Section title="Rules and timings">{h.rules ? <p className="max-w-prose whitespace-pre-line">{h.rules}</p> : <p className="text-soft">Not confirmed yet. Ask the warden or your mess secretary.</p>}</Section>
        {!hasSecretary(db, h.id) && <p className="card p-5">This hostel has no mess secretary on Student Connect yet, so nobody can confirm who lives here. If you live here, ask the student council to give someone this post.</p>}
      </div>
    </div>
  );
}
