"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { ask } from "@/components/ask";
import { Avatar } from "@/components/avatar";
import type { Found } from "@/lib/passes";
import { check, enter, reopen } from "./actions";

const offline = (): { ok?: string; error?: string } => ({ error: "Not saved. Check your connection and try again." });

/** What one pass says, large enough to read at arm's length: green may go in, red may not. */
export function PassResult({ found, at = "", next }: { found: Found; at?: string; next?: () => void }) {
  const [said, setSaid] = useState<{ ok?: string; error?: string } | null>(null), [busy, start] = useTransition(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, [said]);
  const run = (fn: () => Promise<{ ok?: string; error?: string } | null>) => start(async () => { const r = await fn().catch(offline); start(() => setSaid(r)); if (r?.ok) navigator.vibrate?.(30); });
  const good = !!said?.ok || (found.state === "ready" && !said?.error);
  return (
    <div ref={box} tabIndex={-1} className="card overflow-hidden outline-none">
      <p role="status" className={`p-5 text-center text-xl/7 font-bold text-paper ${good ? "bg-good" : "bg-alert"}`}>{said?.ok ?? said?.error ?? (found.note || "This pass is good")}</p>
      <div className="grid gap-5 p-5 md:p-7">
        <div className="flex items-center gap-4"><Avatar id={found.person} name={found.name} size={72} />
          <div className="min-w-0"><p className="display text-2xl/7 font-bold tracking-tight wrap-anywhere">{found.name}</p><p className="text-soft">{found.who}</p><p className="hint">{found.title}</p></div></div>
        {!said && found.state === "ready" && <><p>Compare the name with the college ID.</p>
          <button type="button" className="btn min-h-16 text-xl" disabled={busy} onClick={() => run(() => enter(found.code, at))}>Let in</button></>}
        {!said && found.canReopen && <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => { if (await ask({ text: "Make this pass work again? Do this only if it was checked by mistake.", yes: "Make it work again", danger: true })) run(() => reopen(found.code)); }}>Checked by mistake</button>}
        {next && <button type="button" className={`btn min-h-14 ${said || found.state !== "ready" ? "" : "btn-line"}`} onClick={next}>Next pass</button>}
      </div>
    </div>
  );
}

/** Reads passes with the camera. The reader is loaded only here, and nothing the camera sees leaves the phone except the code. */
export function Scanner({ at }: { at: string }) {
  const video = useRef<HTMLVideoElement>(null), [on, setOn] = useState(false), [error, setError] = useState(""), [found, setFound] = useState<Found | null>(null), [busy, start] = useTransition();
  const look = (text: string) => start(async () => {
    const r = await check(text, at).catch(offline);
    start(() => { if ("found" in r) { setFound(r.found); setError(""); } else setError(r.error ?? ""); });
  });
  const reading = on && !found;
  useEffect(() => {
    if (!reading) return;
    let live = true, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout>, last = "";
    const stop = () => stream?.getTracks().forEach(t => t.stop());
    (async () => {
      const [{ default: jsQR }, camera] = await Promise.all([import("jsqr"), navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })]);
      stream = camera;
      if (!live) return stop();
      const v = video.current!, canvas = document.createElement("canvas"), g = canvas.getContext("2d", { willReadFrequently: true })!;
      v.srcObject = camera; await v.play();
      const read = () => {
        if (!live) return;
        if (v.videoWidth) {
          const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
          canvas.width = v.videoWidth * scale; canvas.height = v.videoHeight * scale;
          g.drawImage(v, 0, 0, canvas.width, canvas.height);
          const text = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })?.data;
          // The same code stays in front of the camera for a while. It is asked about once.
          if (text && text !== last) { last = text; navigator.vibrate?.(15); look(text); }
        }
        timer = setTimeout(read, 150);
      };
      read();
    })().catch((e: unknown) => {
      if (!live) return;
      setOn(false);
      setError(e instanceof DOMException && e.name === "NotAllowedError" ? "The camera is blocked. Allow it in the browser's settings for this site, or type the code." : "The camera did not open. Type the code under the QR instead.");
    });
    return () => { live = false; clearTimeout(timer); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `look` only passes the code on
  }, [reading]);
  if (found) return <PassResult key={found.code} found={found} at={at} next={() => setFound(null)} />;
  return (
    <div className="grid gap-4">
      <div className="relative grid aspect-square place-items-center overflow-hidden rounded-card bg-black text-white [corner-shape:squircle]">
        {on ? <><video ref={video} muted playsInline aria-label="Camera" className="absolute inset-0 size-full object-cover" />
          <span aria-hidden className="relative size-3/5 rounded-[2rem] shadow-[0_0_0_100vmax_rgb(0_0_0/.45)] ring-4 ring-white" /></>
          : <button type="button" className="btn min-h-16 bg-white px-8 text-xl text-black" onClick={() => { setError(""); setOn(true); }}>Open the camera</button>}
      </div>
      <p role="alert" className="card p-5 text-center font-semibold text-alert empty:hidden">{error}</p>
      <form className="card grid gap-3 p-5" onSubmit={e => { e.preventDefault(); look(String(new FormData(e.currentTarget).get("code"))); }}>
        <label className="label mb-0" htmlFor="code">Or type the code under the QR</label>
        <div className="flex gap-2"><input id="code" name="code" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="input min-w-0 flex-1 tracking-widest uppercase" /><button className="btn" disabled={busy}>Check</button></div>
      </form>
    </div>
  );
}
