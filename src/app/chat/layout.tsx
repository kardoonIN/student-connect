import { COLLEGE } from "@/college/college";
import type { Viewport } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Avatar } from "@/components/avatar";
import { ClubSwatch, Thing, type ThingName } from "@/components/club";
import { ThingSwatch } from "@/components/hub";
import { Empty, Page } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { CHANNEL_GROUPS, channelList, type ChannelRow } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { clock, plural, shortDate, todayIST, whoLine } from "@/lib/format";
import { talkRequests } from "@/lib/people";
import { isVerified, type Viewer } from "@/lib/permissions";
import { answer } from "./actions";
import { TeamMark } from "../team-up/team-card";
import { ChannelItem, Fold, Search, Shell } from "./shell";

// Keeps the message box above the phone keyboard.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function ChatLayout({ children }: LayoutProps<"/chat">) {
  const v = await getViewer();
  if (!v) return (
    <Page plain title="Chat"><Empty picture={<Thing name="chat" />} action={<div className="flex flex-wrap gap-3"><Link href="/signin" className="btn">Sign in</Link><Link href="/register" className="btn btn-line">Create your account</Link></div>}>
      Ask seniors, talk to your year, reach a club or meet alumni. Sign in to open the chat.
    </Empty></Page>
  );
  const { suspended } = v.user;
  if (!isVerified(v)) return (
    <Page plain title="Chat"><Empty picture={<Thing name="chat" />} action={<Link href="/clubs" className="btn btn-line">See the clubs</Link>}>
      {suspended ? "Chat is closed for you while your account is suspended. Please speak to the student council."
        : `Chat opens after the student council confirms your account. This keeps it for real ${COLLEGE.name} students and alumni. Until then you can look at clubs, events and notices.`}
    </Empty></Page>
  );
  return <Shell list={<ChatList v={v} />}>{children}</Shell>;
}

function ChatList({ v }: { v: Viewer }) {
  const db = getDb(), asks = talkRequests(db, v), list = channelList(db, v), groups = Map.groupBy(list, c => c.group);
  for (const g of ["Private chats", "Teams and plans"] as const) groups.get(g)?.sort((a, b) => (b.last_id ?? 0) - (a.last_id ?? 0));
  const others = groups.get("Other clubs");
  return (
    <Search on={list.length > 8} className="gutter pt-3 pb-8 lg:px-3 lg:pt-5 lg:pb-3"
      title={<h1 className="mb-5 lg:mb-4 lg:px-3 lg:text-3xl">Chat</h1>} action={<Link href="/people" className="btn btn-line shrink-0 px-4.5">Find people</Link>}>

      {asks.length > 0 && (
        <section aria-label="Requests to connect" className="mb-6 grid gap-2.5">
          {asks.map(p => (
            <ActionForm key={p.id} action={answer} quiet className="rounded-card bg-marker p-4 text-on-marker">
              <input type="hidden" name="slug" value={p.slug} />
              <div className="flex items-center gap-3"><Avatar id={p.id} name={p.name} /><p><Link href={`/people/${p.id}`} className="font-semibold">{p.name}</Link> wants to connect<span className="block text-[.9375rem] opacity-80">{whoLine(p)}</span></p></div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <Submit name="answer" value="accept" className="btn-small bg-on-marker text-marker hover:bg-on-marker/85">Accept</Submit>
                <Submit name="answer" value="decline" className="btn-small bg-on-marker/15 text-on-marker hover:bg-on-marker/25">Decline</Submit>
              </div>
            </ActionForm>
          ))}
        </section>
      )}

      {CHANNEL_GROUPS.slice(0, -1).map(g => groups.has(g) && <Group key={g} title={g} rows={groups.get(g)!} />)}
      {others && <Fold more={plural(others.length, "more club")}><Rows rows={others} /></Fold>}
    </Search>
  );
}

const Group = ({ title, rows }: { title: string; rows: ChannelRow[] }) =>
  <section className="mb-6 not-has-[li]:hidden"><h2 className="mb-2 px-1 text-lg lg:px-3">{title}</h2><Rows rows={rows} /></section>;

const THINGS: Record<string, ThingName> = { general: "chat", "ask-seniors": "cap", "lost-and-found": "bell", alumni: "people", year: "people", branch: "papers", class: "class", hostel: "house", journey: "train", outing: "ticket" };

function Rows({ rows }: { rows: ChannelRow[] }) {
  const today = todayIST();
  return (
    <ul className="card p-1.5 lg:rounded-none lg:bg-transparent lg:p-0">
      {rows.map(c => (
        <ChannelItem key={c.id} slug={c.slug} name={c.title}>
          {c.palette ? <ClubSwatch club={{ palette: c.palette, texture: c.texture! }} size={50} /> : c.team ? <TeamMark kind={c.team} size={50} /> : c.group === "Private chats" ? <Avatar id={c.id} name={c.title} size={50} /> : <ThingSwatch thing={THINGS[c.slug] ?? THINGS[c.plan ?? c.kind] ?? "chat"} className="size-12.5" />}
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-3">
              <b className={`truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{c.title}</b>
              {c.at && <span className={`shrink-0 text-[.8125rem] ${c.unread ? "font-semibold" : "opacity-75"}`}>{c.at.slice(0, 10) === today ? clock(c.at) : shortDate(c.at)}</span>}
            </span>
            <span className="flex items-center gap-3">
              <span className={`min-w-0 flex-1 truncate text-[.9375rem] group-aria-[current=page]:font-normal group-aria-[current=page]:text-on-marker/80 ${c.unread ? "font-semibold" : "text-soft"}`}>{c.last_body ? `${c.last_name}: ${c.last_body}` : "No messages yet"}</span>
              {/* The chat that is open is being read, so it never shows a count. */}
              {c.unread > 0 && <span className="grid h-5.5 min-w-5.5 shrink-0 place-items-center rounded-full bg-hot px-1.5 text-[.8125rem] font-bold text-on-hot [animation:rise_.4s_var(--ease-spring)] group-aria-[current=page]:hidden">{c.unread > 99 ? "99+" : c.unread}<span className="sr-only"> unread</span></span>}
            </span>
          </span>
        </ChannelItem>
      ))}
    </ul>
  );
}
