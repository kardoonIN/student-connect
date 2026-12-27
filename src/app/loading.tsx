"use client";
import { usePathname } from "next/navigation";
import { thingOf } from "@/components/band";
import { Travelling, tone } from "@/components/hub";

/** The page you tapped shows its own colour and object at once. Its words follow. */
export default function Loading() {
  const path = usePathname(), thing = thingOf(path), main = /^\/[^/]+$/.test(path);
  if (/^\/(clubs|fests|people)\/[^/]+$/.test(path)) return <div role="status" className="h-[86svh] animate-pulse bg-paper"><span className="sr-only">Loading</span></div>;
  return (
    <div role="status" className="gutter pt-3 md:pt-8">
      <span className="sr-only">Loading</span>
      <div className={main ? "" : "mx-auto max-w-2xl"}>
        {thing ? <div style={tone(thing)} className={`relative -mx-(--gutter) -mt-19 overflow-hidden rounded-b-[2.25rem] [corner-shape:squircle] md:mx-0 md:mt-0 md:rounded-[2.25rem] ${main ? "h-68 md:h-96" : "h-52 md:h-60"}`}>
          <Travelling name={thing} className={main ? "absolute top-15 -right-6 w-34 md:top-1/2 md:right-[4%] md:w-[min(42%,26rem)] md:-translate-y-1/2" : "absolute -right-5 -bottom-5 size-40 md:right-6 md:-bottom-7 md:size-60"} />
        </div> : <div className="h-10 w-1/2 animate-pulse rounded-full bg-paper" />}
        {[1, 2, 3].map(i => <div key={i} className="card mt-4 h-28 animate-pulse" />)}
      </div>
    </div>
  );
}
