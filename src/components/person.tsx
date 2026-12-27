import Link from "next/link";
import { askToTalk } from "@/app/people/actions";
import { whoLine } from "@/lib/format";
import type { Found } from "@/lib/people";
import { Avatar } from "./avatar";
import { ActionForm, Submit } from "./form";

/** Why this person is shown: the strongest link between us. */
const link = (p: Found, mine: string[]) => {
  const common = p.interests.filter(i => mine.includes(i));
  return p.shared ? "In your club" : p.same_city ? `Also from ${p.city}` : common.length ? `Also likes ${common.slice(0, 2).join(" and ")}` : p.same_branch ? `Also in ${p.branch}` : p.clubs ? `In ${p.clubs}` : "";
};

/** A person to connect with. `mine` are my interests, used to show what we share. */
export function PersonCard({ p, mine, className = "" }: { p: Found; mine: string[]; className?: string }) {
  const why = link(p, mine);
  return (
    <article className={`card relative flex flex-col items-center p-5 text-center ${className}`}>
      <Avatar id={p.id} name={p.name} size={76} />
      <h3 className="mt-3"><Link href={`/people/${p.id}`} className="after:absolute after:inset-0 after:rounded-card">{p.name}</Link></h3>
      <p className="hint">{whoLine(p)}</p>
      <p className="mt-1.5 line-clamp-2 text-[.9375rem]/5 font-semibold">{why || p.headline}</p>
      <ActionForm action={askToTalk} className="relative mt-auto pt-4">
        <input type="hidden" name="id" value={p.id} /><Submit className="btn-small">Connect<span className="sr-only"> with {p.name}</span></Submit>
      </ActionForm>
    </article>
  );
}

/** A person in a list, with what they do and what they can help with. */
export function PersonRow({ p, mine, className = "" }: { p: Found; mine: string[]; className?: string }) {
  const why = link(p, mine);
  return (
    <li className={`relative flex items-start gap-3.5 ${className}`}>
      <Avatar id={p.id} name={p.name} size={52} />
      <div className="min-w-0 flex-1">
        <Link href={`/people/${p.id}`} className="font-semibold after:absolute after:inset-0">{p.name}</Link>
        <p className="hint">{whoLine(p)}{p.headline && `. ${p.headline}`}</p>
        {p.can_help ? <p className="mt-1 text-[.9375rem]/5"><b>Can help with:</b> {p.can_help}</p> : why && <p className="mt-1 text-[.9375rem]/5">{why}</p>}
      </div>
    </li>
  );
}
