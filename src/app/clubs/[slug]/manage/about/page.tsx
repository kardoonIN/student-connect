import type { Metadata } from "next";
import { LookPicker } from "@/app/clubs/new/look-picker";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import { NoAccess, Page } from "@/components/ui";
import { isPlaceholder } from "@/lib/format";
import { canEditClub } from "@/lib/permissions";
import { edit } from "../actions";
import { desk } from "../load";

export const metadata: Metadata = { title: "Club page" };

export default async function About({ params }: PageProps<"/clubs/[slug]/manage/about">) {
  const { v, club } = await desk(params), own = (s: string) => (isPlaceholder(s) ? "" : s);
  if (!canEditClub(v, club)) return <NoAccess>Only the coordinators of {club.name} can change its page.</NoAccess>;
  return (
    <Page mark={club} title="Club page" intro={club.source ? `We collected this text from ${club.source}. Check it, change it and save, and it becomes your own.` : "This is what everyone reads about you."}>
      <ActionForm action={edit} className="grid gap-6">
        <input type="hidden" name="club" value={club.id} />
        <Field label="One line about you" name="tagline" defaultValue={own(club.tagline)} maxLength={120} placeholder="For example: The dance club, Indian and western" />
        <Area label="About" name="about" defaultValue={own(club.about)} maxLength={2000} addIdeas ideas={["We meet on [day] at [time] in [place].", "New people are welcome. You do not need experience.", "Every year we take part in [event]."]} hint="What do members do in a normal week?" />
        <Area label="How to join" name="how_to_join" defaultValue={own(club.how_to_join)} maxLength={1000} hint="When do you take new people, and what should they be ready for?" />
        <LookPicker name={club.name} slug={club.slug} palette={club.palette} texture={club.texture} />
        <Field label="Instagram link (optional)" name="instagram" type="url" defaultValue={club.instagram} maxLength={300} placeholder="https://www.instagram.com/yourclub" />
        <Field label="Website (optional)" name="website" type="url" defaultValue={club.website} maxLength={300} placeholder="https://" />
        <div><Submit className="min-h-13 w-full px-10 sm:w-auto">Save</Submit></div>
      </ActionForm>
    </Page>
  );
}
