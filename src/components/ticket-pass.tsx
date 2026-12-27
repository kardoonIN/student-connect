import { headers } from "next/headers";
import type { ReactNode } from "react";
import { LiveRefresh } from "@/app/sports/live";
import type { MyPass } from "@/lib/passes";
import { clock, longDate, utcToIST } from "@/lib/format";
import { palette, studio } from "@/lib/posters";
import { Sculpture, Thing } from "./club";
import { QR } from "./qr";

/** What a person shows at the door: the stage of the club or fest, a tear line, and the code. After it is used, a tick takes the place of the code. */
export async function TicketPass({ pass, title, line, name, who, look, children }: { pass: MyPass; title: string; line: ReactNode; name: string; who: string; look: { palette: string; texture: string } | null; children?: ReactNode }) {
  const h = await headers(), link = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/pass/${pass.code}`;
  const at = pass.used && utcToIST(pass.used);
  return (
    <div className="gutter pt-2 pb-16 md:pt-8">
      <article className="mx-auto max-w-sm drop-shadow-xl">
        <header className="relative z-10 flex min-h-52 flex-col justify-end overflow-hidden rounded-[2rem] p-6" style={look ? { ...studio(look.palette), color: palette(look.palette).fg } : { background: "var(--marker)", color: "var(--on-marker)" }}>
          <div aria-hidden className="absolute -top-4 -right-8 w-44">{look ? <Sculpture club={look} eager sizes="11rem" /> : <Thing name="ticket" small={false} />}</div>
          <h1 className="relative max-w-[12ch] text-3xl/8! wrap-anywhere">{title}</h1>
          <p className="relative mt-2">{line}</p>
        </header>
        <div className="relative rounded-[2rem] bg-paper p-6 text-center [animation:print_.8s_var(--ease-out)]">
          <span aria-hidden className="absolute inset-x-8 top-0 border-t-2 border-dashed border-line" />
          {at ? (
            <div role="status" className="grid aspect-square place-content-center justify-items-center gap-4 rounded-card bg-good text-paper [animation:bloom_.6s_var(--ease-out)]">
              <svg aria-hidden width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 13 4.5 4.5L19 7.5" pathLength="1" strokeDasharray="1" className="[animation:tick_.45s_.25s_var(--ease-out)_backwards]" /></svg>
              <p className="display text-3xl font-bold tracking-tight">You are in</p><p>Checked on {longDate(at)}, {clock(at)}</p>
            </div>
          ) : <><QR text={link} label="Your pass as a QR code" className="w-full rounded-card" /><LiveRefresh /></>}
          <p className="display mt-5 text-2xl/7 font-bold tracking-tight wrap-anywhere">{name}</p>
          <p className="text-soft">{who}</p>
          {!at && <><p className="mt-3 text-lg font-semibold tracking-[.14em] tabular-nums">{pass.code.match(/.{1,4}/g)!.join(" ")}</p>
            <p className="hint mt-4">It works once. Keep your college ID ready, and don&apos;t send this to anyone: whoever shows it first gets in.</p></>}
        </div>
      </article>
      {children && <div className="mx-auto mt-6 grid max-w-sm gap-2.5">{children}</div>}
    </div>
  );
}
