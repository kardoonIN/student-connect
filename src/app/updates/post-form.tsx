"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionForm, Area, Field, Submit } from "@/components/form";
import type { Result } from "@/lib/act";
import { fileSize } from "@/lib/format";
import { postUpdate } from "./actions";
import { PHOTO_TYPES } from "./photo-types";

/** Write an update for one club, with one photo if they like. `leave` goes to the club page after posting. */
export function PostForm({ club, name, maxBytes, leave }: { club: string; name: string; maxBytes: number; leave?: boolean }) {
  const [photo, setPhoto] = useState<{ url: string; text: string } | null>(null), [problem, setProblem] = useState("");
  const picker = useRef<HTMLInputElement>(null), router = useRouter();

  function choose(file?: File) {
    // Checked here as well, so nobody spends mobile data on a file the server will refuse.
    const bad = !file ? "" : !PHOTO_TYPES.includes(file.type) ? "That is not a JPG, PNG or WebP picture." : file.size > maxBytes ? "That photo is larger than 8 MB. Choose a smaller one." : "";
    if (photo) URL.revokeObjectURL(photo.url);
    if ((bad || !file) && picker.current) picker.current.value = "";
    setProblem(bad);
    setPhoto(file && !bad ? { url: URL.createObjectURL(file), text: `${file.name}, ${fileSize(file.size)}` } : null);
  }
  async function send(prev: Result, form: FormData): Promise<Result> {
    const r = await postUpdate(prev, form);
    if (r?.ok) { choose(); if (leave) router.push(`/clubs/${club}#updates`); }
    return r;
  }

  return (
    <ActionForm action={send} reset className="grid gap-6">
      <input type="hidden" name="club" value={club} />
      <Area label="What is new?" name="body" required minLength={3} maxLength={1000} rows={5} hint={`Practice, results, something you built. Everyone can read it on the page of ${name}.`} />
      <div>
        <label className="relative grid cursor-pointer place-items-center overflow-hidden rounded-inner bg-wash text-center transition-[scale] duration-500 ease-spring [corner-shape:squircle] active:scale-98 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
          <input ref={picker} type="file" name="photo" accept={PHOTO_TYPES.join()} onChange={e => choose(e.target.files?.[0])} aria-describedby="photo-problem" className="absolute inset-0 z-10 cursor-pointer opacity-0" />
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a file on this phone, not a web address
            <img src={photo.url} alt={`Your photo: ${photo.text}. Press to choose another.`} className="max-h-112 w-full object-contain [animation:turn-in_.5s_var(--ease-spring)]" />
          ) : (
            <span className="grid justify-items-center gap-1 px-5 py-8">
              <svg aria-hidden width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mb-1.5"><path d="M6.5 4.5h11A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V7a2.5 2.5 0 0 1 2.5-2.5z" /><path d="m4.3 16.5 4.2-4.2a1.6 1.6 0 0 1 2.2 0l6.3 6.4M14 14.8l1.5-1.5a1.6 1.6 0 0 1 2.2 0l2.2 2.2M15 8.9h.01" /></svg>
              <b className="font-semibold">Add a photo (optional)</b><span className="hint">JPG, PNG or WebP, up to 8 MB</span>
            </span>
          )}
        </label>
        <p id="photo-problem" role="alert" className="mt-2 font-semibold text-alert empty:hidden">{problem}</p>
        {photo && <div className="mt-2 flex items-center justify-between gap-3"><p className="hint min-w-0 truncate">{photo.text}</p><button type="button" className="btn btn-line btn-small shrink-0" onClick={() => choose()}>Remove photo</button></div>}
      </div>
      {photo && <>
        <Field label="What is in the photo?" name="photo_alt" required minLength={3} maxLength={200} autoComplete="off" hint="Read out to students who cannot see it. For example: five members singing on the main stage." />
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="allowed" required className="mt-0.5 size-6 shrink-0" />I have permission from the people in this photo.</label>
      </>}
      <Submit className="sm:justify-self-start">Post update</Submit>
    </ActionForm>
  );
}
