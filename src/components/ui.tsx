import Link from "next/link";
import type { ReactNode } from "react";
import type { ThingName } from "./club";
import { Band, type Mark } from "./band";
import { Stage, ThingSwatch } from "./hub";
import { Icon } from "./icons";

/** Page frame: one heading, an optional line under it, an optional main action. A main place also names its `thing` and gets its coloured poster on top. Every other page gets a short coloured band; `mark` changes its look and `plain` leaves it out. */
export function Page({ title, intro, action, thing, mark, plain, wide = false, children }: { title: ReactNode; thing?: ThingName; mark?: Mark; plain?: boolean; intro?: ReactNode; action?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`gutter ${thing ? "pt-2" : "pt-3"} pb-16 md:pt-8`}>
      <div className={wide ? "" : "mx-auto max-w-2xl"}>
        {thing ? <Stage thing={thing} title={title} line={intro} action={action} /> : plain ? <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 md:mb-10"><h1>{title}</h1>{action}</header> : <>
          <Band title={title} mark={mark} />
          <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-4 ${intro || action ? "mt-5 mb-7 md:mt-7 md:mb-9" : "mb-6 md:mb-9"}`}>
            {intro && <div className="max-w-xl text-[1.0625rem]/6 text-soft md:text-lg">{intro}</div>}{action}
          </div>
        </>}
        {children}
      </div>
    </div>
  );
}

export function Section({ title, more, children, className = "" }: { title: ReactNode; more?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mb-10 md:mb-14 ${className}`}>
      <div className="mb-3.5 flex items-baseline justify-between gap-4"><h2>{title}</h2>{more && <div className="shrink-0">{more}</div>}</div>
      {children}
    </section>
  );
}

/** Used when there is nothing to show. Say what to do next. */
export function Empty({ children, action, picture }: { children: ReactNode; action?: ReactNode; picture?: ReactNode }) {
  return (
    <div className="card p-6">
      {picture && <div className="mb-4 size-28">{picture}</div>}
      <p className="max-w-prose">{children}</p>{action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Used when a signed-in person may not see something. */
export function NoAccess({ children }: { children: ReactNode }) {
  return <Page title="You can't open this"><Empty>{children}</Empty></Page>;
}

/** Shows that a row opens something. It turns when the row unfolds in place. */
export const Chevron = () => <span aria-hidden className="shrink-0 text-field transition-[rotate] duration-300 group-open:rotate-90"><Icon name="next" size={18} /></span>;
/** A place as a row: its colour and object, its name and one live line. For places that matter less than a `HubTile`. */
export const PlaceRow = ({ href, thing, title, line, live }: { href: string; thing: ThingName; title: string; line: ReactNode; live?: boolean }) => (
  <RowLink href={href} title={title} picture={<ThingSwatch thing={thing} travels className="size-14" />} note={<>{live && <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-hot" />}{live ? <b className="font-semibold text-ink">{line}</b> : line}</>} />
);
/** One row of `.rows` that opens a page when it is tapped anywhere. */
export const RowLink = ({ href, title, note, picture }: { href: string; title: ReactNode; note?: ReactNode; picture?: ReactNode }) => (
  <li><Link href={href} className="flex min-h-8 items-center gap-3.5 after:absolute after:inset-0">{picture}
    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span>{note && <span className="hint block wrap-anywhere">{note}</span>}</span><Chevron /></Link></li>
);
