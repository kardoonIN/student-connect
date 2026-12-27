"use client";
import { useState } from "react";
import { ActionForm, Area, Choice, Field, Submit, Switch } from "@/components/form";
import type { Desk } from "@/lib/notices";
import { addNotice } from "../actions";

export function NoticeForm({ desks, start }: { desks: Desk[]; start: string }) {
  const [key, setKey] = useState(start), desk = desks.find(d => d.key === key)!;
  return (
    <ActionForm action={addNotice} draft="notice" className="grid gap-6">
      <input type="hidden" name="club" value={desk.club} />
      {desks.length > 1 && <Choice label="From" name="as" value={key} onChange={e => setKey(e.target.value)}>{desks.map(d => <option key={d.key} value={d.key}>{d.name}</option>)}</Choice>}
      <Choice key={key} label="Who should get this" name="audience" hint={desk.club ? "Club notices go to followers and members, and show on your club page." : undefined}>
        {desk.to.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
      </Choice>
      <Field label="Title" name="title" required maxLength={120} ideas={["Meeting today at ", "Timing changed for ", "Last date for ", "Please bring "]} />
      <Area label="Notice" name="body" required maxLength={4000} rows={7} hint="Say what, when, where and whom to ask." />
      {desk.urgent && <Switch name="urgent" label="Urgent" hint="Highlights the notice and sends an alert to each person. Use it only when people must act soon." />}
      <Submit>Post notice</Submit>
    </ActionForm>
  );
}
