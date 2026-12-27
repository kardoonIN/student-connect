import type { Metadata } from "next";
import { Summary } from "@/components/fold";
import { ActionForm, Field, Submit } from "@/components/form";
import { Empty, NoAccess, Page, Section } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canKeepHalls, halls, type Hall } from "@/lib/halls";
import { retire, save } from "./actions";

export const metadata: Metadata = { title: "Halls" };

const Fields = ({ h }: { h?: Hall }) => <>
  {h && <input type="hidden" name="id" value={h.id} />}
  <Field label="Name" name="name" defaultValue={h?.name} required minLength={2} maxLength={80} />
  <Field label="Other names (optional)" name="also" defaultValue={h?.also.join(", ")} maxLength={300} hint="How people also write it, with commas between, such as LH 2, Lecture Hall Two." />
  <Field label="Building (optional)" name="building" defaultValue={h?.building} maxLength={80} />
  <Field label="Getting there (optional)" name="access" defaultValue={h?.access} maxLength={200} hint="For example: ground floor, step-free from the main gate." />
</>;

export default async function Halls() {
  const v = await requireViewer(), list = halls(getDb());
  if (!canKeepHalls(v)) return <NoAccess>This page is for the General Secretaries, Joint Secretaries and the platform admin.</NoAccess>;
  return (
    <Page title="Halls" intro="With all the names of a hall, the app sees when two events want the same one.">
      <Section title="In the list">
        {list.length ? <div className="rows">{list.map(h => (
          <details key={h.id}><Summary>{h.name}<span className="hint block font-normal">{[h.also.length && `Also ${h.also.join(", ")}`, h.building].filter(Boolean).join(". ") || "No other names yet"}</span></Summary>
            <ActionForm action={save} className="grid gap-5 pt-4"><Fields h={h} /><Submit className="sm:justify-self-start">Save</Submit></ActionForm>
            <ActionForm action={retire} className="mt-3 pb-2"><input type="hidden" name="id" value={h.id} /><Submit className="btn-danger btn-small" confirm={`Take ${h.name} off the list? Past events keep their words.`}>Take off the list</Submit></ActionForm>
          </details>
        ))}</div> : <Empty>No halls yet. Until then the app compares the words of each venue, and misses short forms such as LH 2.</Empty>}
      </Section>
      <Section title="Add a hall"><ActionForm action={save} reset className="grid gap-5"><Fields /><Submit className="sm:justify-self-start">Add the hall</Submit></ActionForm></Section>
    </Page>
  );
}
