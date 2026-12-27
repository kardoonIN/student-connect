"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionForm, Area, AudiencePicker, Field, Submit } from "@/components/form";
import type { Result } from "@/lib/act";
import { PHOTO_TYPES } from "../../updates/photo-types";
import { share } from "../actions";

/** The photo fills the card, so the person sees what others will see before sharing it. */
export function MomentForm({ audiences, maxBytes }: { audiences: Record<string, string>; maxBytes: number }) {
  const [photo, setPhoto] = useState(""), [problem, setProblem] = useState(""), picker = useRef<HTMLInputElement>(null), router = useRouter();
  function choose(file?: File) {
    // Checked here as well, so nobody spends mobile data on a file the server will refuse.
    const bad = !file ? "" : !PHOTO_TYPES.includes(file.type) ? "That is not a JPG, PNG or WebP picture." : file.size > maxBytes ? "That photo is larger than 8 MB. Choose a smaller one." : "";
    if (photo) URL.revokeObjectURL(photo);
    if ((bad || !file) && picker.current) picker.current.value = "";
    setProblem(bad); setPhoto(file && !bad ? URL.createObjectURL(file) : "");
  }
  async function send(prev: Result, form: FormData): Promise<Result> {
    const r = await share(prev, form);
    if (r?.ok) router.push("/circle");
    return r;
  }
  return (
    <ActionForm action={send} className="grid gap-6">
      <Area label="What is happening?" name="body" required={!photo} maxLength={280} rows={3} />
      <div>
        <label className="relative grid cursor-pointer place-items-center overflow-hidden rounded-inner bg-wash text-center transition-[scale] duration-500 ease-spring active:scale-98 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink">
          <input ref={picker} type="file" name="photo" accept={PHOTO_TYPES.join()} onChange={e => choose(e.target.files?.[0])} aria-describedby="photo-problem" className="absolute inset-0 z-10 cursor-pointer opacity-0" />
          {photo
            // eslint-disable-next-line @next/next/no-img-element -- a file on this phone, not a web address
            ? <img src={photo} alt="Your photo. Press to choose another." className="max-h-112 w-full object-contain [animation:turn-in_.5s_var(--ease-spring)]" />
            : <span className="px-5 py-8"><b className="font-semibold">Add a photo (optional)</b><span className="hint block">JPG, PNG or WebP, up to 8 MB</span></span>}
        </label>
        <p id="photo-problem" role="alert" className="mt-2 font-semibold text-alert empty:hidden">{problem}</p>
        {photo && <button type="button" className="btn btn-line btn-small mt-2" onClick={() => choose()}>Remove photo</button>}
      </div>
      {photo && <>
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="allowed" required className="mt-0.5 size-6 shrink-0" />Everyone in this photo said yes to it.</label>
        <Field label="What is in the photo? (optional)" name="photo_alt" maxLength={200} autoComplete="off" hint="Read out to people who cannot see it." />
      </>}
      <AudiencePicker value="circle" options={audiences} />
      <Submit className="min-h-14 text-lg">Share</Submit>
    </ActionForm>
  );
}
