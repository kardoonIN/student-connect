"use client";
import { useState } from "react";
import { ActionForm, Area, Choice, Field, Submit } from "@/components/form";
import type { EventDetails } from "@/lib/events";
import { addEvent, change } from "../actions";
import { ClashCheck } from "./clash-check";

/** The words and the button follow the chosen organiser, because only a General Secretary's own part goes live at once. */
export function EventForm({ desks, start, fests, fest, kinds, venues, today, event }: {
  desks: { slug: string; name: string; live: boolean }[]; start: string; fests: { slug: string; name: string }[]; fest: string; kinds: readonly string[]; venues: string[]; today: string;
  /** Set when an event is being changed. `open` means people can see it already, `back` that the council sent it back. */
  event?: EventDetails & { id: number; open: boolean; back: boolean };
}) {
  const [club, setClub] = useState(start), live = desks.find(d => d.slug === club)!.live;
  return (
    <ActionForm action={event ? change : addEvent} draft={event ? undefined : "event"} className="grid gap-6">
      {event ? <><input type="hidden" name="id" value={event.id} /><p>{live ? "Your change goes live at once." : event.open ? "The council checks a change first. Until they approve it, people see the old details." : "The council checks the event with your changes."} If the title, time or venue changes, everyone who is going gets an alert.</p></>
        : <Choice label="Organised by" name="club" value={club} onChange={e => setClub(e.target.value)} hint={live ? "This goes live at once, because you lead this part of the council." : "The council checks it first. After that everyone can see it and register."}>{desks.map(d => <option key={d.slug} value={d.slug}>{d.name}</option>)}</Choice>}
      <Field label="Title" name="title" defaultValue={event?.title} required maxLength={90} />
      <fieldset><legend className="label">What kind is it?</legend><div className="flex flex-wrap gap-2">{kinds.map(k => <label key={k} className="chip bg-wash"><input type="radio" name="kind" value={k} defaultChecked={event?.kind === k} className="sr-only" />{k}</label>)}</div></fieldset>
      <div className="fields">
        <Field label="Date" name="day" type="date" defaultValue={event?.starts_at.slice(0, 10)} min={today} required />
        <Field label="Starts" name="from" type="time" defaultValue={event?.starts_at.slice(11)} required />
        <Field label="Ends" name="to" type="time" defaultValue={event?.ends_at.slice(11)} required />
      </div>
      <Field label="Venue" name="venue" defaultValue={event?.venue} required maxLength={90} known={venues} autoComplete="off" />
      <ClashCheck skip={event && !event.back ? { day: event.starts_at.slice(0, 10), from: event.starts_at.slice(11), to: event.ends_at.slice(11), venue: event.venue } : undefined} />
      <Area label="What will happen" name="about" defaultValue={event?.about} required maxLength={2000} rows={5} hint="Say who can come, what to bring and whom to ask." />
      <details open={!!(event?.places || fest)} className="group"><summary className="link min-h-11 list-none content-center [&::-webkit-details-marker]:hidden">Limit the places, or add it to a fest</summary><div className="mt-4 grid gap-6">
      <Field label="How many places? (optional)" name="places" type="number" defaultValue={event?.places ?? ""} inputMode="numeric" min={1} max={5000} ideas={["30", "60", "120"]} hint="Leave it empty if anyone can come." />
      <Choice label="Part of a fest?" name="fest" defaultValue={fest}><option value="">No</option>{fests.map(f => <option key={f.slug} value={f.slug}>{f.name}</option>)}</Choice></div></details>
      <p className="hint">{live ? "Posting here" : "Approval here"} is by the student council. It is not the institute&apos;s official permission, which you still need to get separately.</p>
      <Submit className="sm:justify-self-start">{event ? "Save changes" : live ? "Post event" : "Send for approval"}</Submit>
    </ActionForm>
  );
}
