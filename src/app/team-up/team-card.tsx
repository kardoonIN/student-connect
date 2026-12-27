import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Thing } from "@/components/club";
import { longDate, plural, todayIST, whoLine } from "@/lib/format";
import { studio } from "@/lib/posters";
import { isLooking, type TeamRow } from "@/lib/teams";

/** Each kind of team has its own 3D object on its own studio colour. */
export const LOOK = {
  Hackathon: ["pass", "neel"], Project: ["team", "lemon"], Study: ["cap", "mint"], Sports: ["flag", "peacock"], Event: ["calendar", "sky"], Other: ["people", "jamun"],
} as const;

export function TeamMark({ kind, size = 48 }: { kind: TeamRow["kind"]; size?: number }) {
  const [thing, colour] = LOOK[kind];
  return <span className="grid shrink-0 place-items-center overflow-hidden rounded-[32%]" style={{ width: size, height: size, ...studio(colour) }}><Thing name={thing} className="size-[94%] object-contain" /></span>;
}

/** An empty place in a team. */
export const FreeSeat = ({ size }: { size: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0"><circle cx="20" cy="20" r="18.4" strokeDasharray="4.2 4.06" /><path d="M20 15v10M15 20h10" /></svg>
);

/** The team as seats: people who joined, then empty rings for free places. */
function Seats({ team: t }: { team: TeamRow }) {
  const taken = Math.min(t.places - t.left, 4), free = Math.min(t.left, Math.max(4 - taken, 1));
  return (
    <span aria-hidden className="flex gap-1.5">
      {taken > 0 && <span className="flex -space-x-2">{Array.from({ length: taken }, (_, i) =>
        <span key={i} className="size-9 rounded-full bg-field ring-3 ring-paper">{t.people[i] && <Avatar id={t.people[i].id} name={t.people[i].name} size={36} />}</span>)}</span>}
      {Array.from({ length: free }, (_, i) => <span key={i} className="text-soft"><FreeSeat size={36} /></span>)}
    </span>
  );
}

export const placesLeft = (t: TeamRow) => (t.left ? `${plural(t.left, "place")} left` : "Full");

/** Where I stand with this team, or nothing. */
export const TeamTag = ({ team: t }: { team: TeamRow }) =>
  t.waiting > 0 ? <span className="tag tag-hot">{plural(t.waiting, "request")}</span> : t.mine === "in" ? <span className="tag tag-good">You are in</span> : t.mine === "asked" ? <span className="tag">You asked</span> : null;

/** What the team is looking for. */
export const Skills = ({ team: t }: { team: TeamRow }) => t.skills.length > 0 && <ul aria-label="Skills needed" className="mt-3 flex flex-wrap gap-1.5">{t.skills.map(s => <li key={s} className="tag min-h-7 px-3 text-[.9375rem] whitespace-normal">{s}</li>)}</ul>;

export function TeamCard({ team: t }: { team: TeamRow }) {
  return (
    <article className="card relative flex h-full flex-col p-5 transition-[scale] duration-500 ease-spring active:scale-97">
      <div className="flex items-start gap-4">
        <h3 className="line-clamp-3 min-w-0 flex-1 text-[1.375rem]/[1.15] font-bold tracking-[-.025em] wrap-anywhere"><Link href={`/team-up/${t.id}`} className="after:absolute after:inset-0 after:rounded-card">{t.title}</Link></h3>
        <TeamMark kind={t.kind} size={68} />
      </div>
      <p className="hint mt-2">{t.kind}{isLooking(t) ? (t.closes_on === todayIST() ? ", open till tonight" : `, open till ${longDate(t.closes_on)}`) : ", closed"}</p>
      <Skills team={t} />
      <p className="mt-auto flex items-center gap-3 pt-5"><Seats team={t} /><b className="font-semibold">{placesLeft(t)}</b></p>
      {t.starter && <div className="mt-4 flex min-h-13 items-center gap-3 border-t border-line pt-4">
        <Avatar id={t.starter.id} name={t.starter.name} size={36} />
        <p className="min-w-0 flex-1 text-[.9375rem]/5"><span className="block truncate font-semibold">{t.mine === "starter" ? "You started this" : t.starter.name}</span><span className="block truncate text-soft">{whoLine(t.starter)}</span></p>
        <TeamTag team={t} />
      </div>}
    </article>
  );
}
