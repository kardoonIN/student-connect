import type { Metadata } from "next";
import Link from "next/link";
import { Sculpture } from "@/components/club";
import { Page } from "@/components/ui";
import { getDb } from "@/lib/db";
import { allFests, festDates, festState } from "@/lib/fests";
import { daysTo, plural } from "@/lib/format";
import { palette, studio } from "@/lib/posters";

export const metadata: Metadata = { title: "Fests" };
export const dynamic = "force-dynamic";

export default function Fests() {
  return (
    <Page wide thing="fest" title="Fests" intro="The big days on campus.">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3">{allFests(getDb()).map((f, i) => {
        const state = festState(f), big = state !== "none" || i < 2;
        return (
          <li key={f.id} className={state === "none" ? "" : "sm:col-span-2"}>
            <Link href={`/fests/${f.slug}`} className={`tile flex h-full flex-col justify-end p-5 md:p-6 ${big ? "min-h-72 md:min-h-80" : "min-h-44"}`} style={{ ...studio(f.palette), color: palette(f.palette).fg }}>
              <Sculpture club={f} eager={i < 2} sizes="(min-width: 768px) 24rem, 70vw" className={`absolute -right-[8%] object-contain ${big ? "-top-[4%] w-64 md:w-76" : "top-1/2 w-40 -translate-y-1/2"}`} />
              {state !== "none" && <span className="display relative mb-auto text-xl font-bold">{state === "on" ? "On now" : `${plural(daysTo(f.starts_on!), "day")} to go`}</span>}
              <h2 className={`relative max-w-[60%] leading-none! tracking-[-.025em]! ${big ? "text-4xl! md:text-5xl!" : "text-2xl!"}`}>{f.name}</h2>
              <p className="relative mt-2 max-w-[60%] text-[.9375rem]/5 font-medium">{festDates(f) ?? "Dates to be announced"}</p>
            </Link>
          </li>
        );
      })}</ul>
    </Page>
  );
}
