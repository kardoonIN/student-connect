"use client";
import { useRef, useState } from "react";
import { PHOTO_TYPES } from "@/app/updates/photo-types";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import type { ListingKind } from "@/lib/listings";
import { post } from "../actions";

const WORDS: Record<ListingKind, { name: string; title: string; place: string; ideas: string[]; note: string }> = {
  lost: { name: "I lost something", title: "What did you lose?", place: "Where did you last have it?", ideas: ["ID card", "Water bottle", "Calculator", "Keys", "Earphones"], note: "Colour, brand, or a mark on it. Leave out your roll number and phone number." },
  found: { name: "I found something", title: "What did you find?", place: "Where did you find it?", ideas: ["ID card", "Water bottle", "Calculator", "Keys", "Earphones"], note: "Don't write a detail that only the owner would know, such as a mark or what is inside. Ask them for it." },
  give: { name: "Give away", title: "What are you giving away?", place: "Where can they collect it?", ideas: ["Books", "Notes", "Drawing board", "Lab coat"], note: "What condition it is in." },
  lend: { name: "Lend", title: "What can you lend?", place: "Where can they collect it?", ideas: ["Lab coat", "Calculator", "Books"], note: "For how long, and when you need it back." },
  sell: { name: "Sell", title: "What are you selling?", place: "Where can they see it?", ideas: ["Cycle", "Table lamp", "Books", "Cooler"], note: "How old it is and what condition it is in." },
  want: { name: "I need something", title: "What do you need?", place: "Where can you collect it? (optional)", ideas: ["Lab coat", "Drawing board", "Books", "Cycle"], note: "For how long, and by when." },
};

export function ItemForm({ start, maxBytes }: { start: ListingKind; maxBytes: number }) {
  const [kind, setKind] = useState(start), [photo, setPhoto] = useState(""), [problem, setProblem] = useState(""), w = WORDS[kind];
  const picker = useRef<HTMLInputElement>(null);
  function choose(file?: File) {
    // Checked here as well, so nobody spends mobile data on a file the server will refuse.
    const bad = !file ? "" : !PHOTO_TYPES.includes(file.type) ? "That is not a JPG, PNG or WebP picture." : file.size > maxBytes ? "That photo is larger than 8 MB. Choose a smaller one." : "";
    if ((bad || !file) && picker.current) picker.current.value = "";
    setProblem(bad); setPhoto(file && !bad ? file.name : "");
  }
  return (
    <ActionForm action={post} draft="pass-on" className="grid gap-6">
      <fieldset><legend className="label">What is this about?</legend>
        <div className="grid grid-cols-2 gap-2">{(Object.keys(WORDS) as ListingKind[]).map(k => (
          <label key={k} className="chip min-h-13 bg-wash px-3 text-center whitespace-normal"><input type="radio" name="kind" value={k} checked={k === kind} onChange={() => setKind(k)} className="sr-only" />{WORDS[k].name}</label>
        ))}</div>
      </fieldset>
      <Field key={"t" + kind} label={w.title} name="title" required minLength={3} maxLength={80} autoComplete="off" ideas={w.ideas} />
      <Field key={"p" + kind} label={w.place} name="place" maxLength={80} autoComplete="off" />
      {kind === "sell" && <Field label="Price in rupees (optional)" name="price" type="number" inputMode="numeric" min={1} max={100000} hint="Only for information. No payment goes through the app." />}
      <Area label="Details (optional)" name="about" maxLength={500} rows={3} hint={w.note} />
      <div>
        <p className="label" id="photo-label">Photo (optional)</p>
        <label className="btn btn-line relative w-full has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
          <input ref={picker} type="file" name="photo" accept={PHOTO_TYPES.join()} onChange={e => choose(e.target.files?.[0])} aria-labelledby="photo-label" aria-describedby="photo-note photo-problem" className="absolute inset-0 cursor-pointer opacity-0" />
          <span className="truncate">{photo || "Add a photo"}</span>
        </label>
        <p id="photo-note" className="hint mt-1">{kind === "found" ? "Cover names, numbers and the mark that only the owner would know." : "Cover any roll number, phone number or face."}</p>
        <p id="photo-problem" role="alert" className="mt-1 font-semibold text-alert empty:hidden">{problem}</p>
        {photo && <button type="button" className="link mt-1 min-h-11" onClick={() => choose()}>Remove photo</button>}
      </div>
      {photo && <Field label="What is in the photo?" name="photo_alt" required minLength={3} maxLength={200} autoComplete="off" hint="Read out to students who cannot see it." />}
      <Submit className="min-h-14 text-lg">Post it</Submit>
    </ActionForm>
  );
}
