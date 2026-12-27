"use client";
import { useState } from "react";
import { ActionForm, Area, Choice, Field, Submit } from "@/components/form";
import { propose } from "./actions";
import { LookPicker } from "./look-picker";

export function NewClubForm({ kinds, wings }: { kinds: readonly string[]; wings: Record<string, string> }) {
  const [name, setName] = useState("");
  return (
    <ActionForm action={propose} className="grid gap-6">
      <Field label="Name of the club" name="name" required maxLength={40} hint="Short names look best." onChange={e => setName(e.target.value.trim())} />
      <Choice label="What kind of club is it?" name="kind" defaultValue="" required>
        <option value="" disabled>Choose one</option>
        {kinds.map(k => <option key={k}>{k}</option>)}
      </Choice>
      <Choice label="Which part of the council looks after it?" name="wing" defaultValue="" required>
        <option value="" disabled>Choose one</option>
        {Object.entries(wings).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </Choice>
      <Field label="Tagline (optional)" name="tagline" maxLength={120} hint="One line that says what you do." />
      <Area label="About the club (optional)" name="about" maxLength={2000} hint="What do members do? When do you meet? You can finish this later." />
      <LookPicker name={name} palette="neel" texture="dots" />
      <Area label="Why should it be listed?" name="proposal_note" required maxLength={1000}
        hint="Write the name of the faculty member in charge, who runs the club, and when it started. Only you and the General Secretary can read this." />
      <Field label="Instagram link (optional)" name="instagram" type="url" maxLength={300} placeholder="https://www.instagram.com/yourclub" />
      <div><Submit className="w-full sm:w-auto">Send to the General Secretary</Submit></div>
    </ActionForm>
  );
}
