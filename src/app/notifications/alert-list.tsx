"use client";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { clock, postedOn } from "@/lib/format";
import { markRead, tidy } from "./actions";

type Row = { id: number; text: string; link: string; read: number; at: string };

/** Opening this marks the shown alerts as read, but remembers which ones were new so they stay marked on this view. "Edit" lets several be put away together. */
export function AlertList({ alerts, archived }: { alerts: Row[]; archived: boolean }) {
  const [fresh] = useState(() => new Set(alerts.filter(a => !a.read).map(a => a.id))), [edit, setEdit] = useState(false);
  useEffect(() => { if (fresh.size) startTransition(() => markRead([...fresh])); }, [fresh]);
  const words = (a: Row) => <><span className="flex-1"><span className={fresh.has(a.id) || !a.read ? "font-semibold" : ""}>{a.text}</span>
    <span className="hint block">{postedOn(a.at)}, {clock(a.at)}</span></span>{(fresh.has(a.id) || !a.read) && <span className="tag tag-hot">New</span>}</>;
  return (
    <ActionForm action={tidy}>
      <div className="mb-3 flex items-baseline justify-between gap-4"><h2>{archived ? "Archived" : "Updates"}</h2><button type="button" className="link min-h-11" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "Done" : "Edit"}</button></div>
      <ul className="rows">
        {alerts.map(a => (
          <li key={a.id}>{edit ? <label className="flex min-h-11 cursor-pointer items-center gap-3.5"><input type="checkbox" name="id" value={a.id} className="size-6 shrink-0" />{words(a)}</label>
            : <Link href={a.link} className="flex min-h-11 items-center gap-3">{words(a)}</Link>}</li>
        ))}
      </ul>
      {edit && <div className="mt-4 flex flex-wrap gap-2.5">{archived ? <Submit name="do" value="back">Put back</Submit> : <><Submit name="do" value="archive">Archive</Submit><Submit name="do" value="later" className="btn-line">Remind me tomorrow</Submit></>}</div>}
    </ActionForm>
  );
}
