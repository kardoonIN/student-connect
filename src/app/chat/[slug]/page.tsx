import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ActionForm, Submit } from "@/components/form";
import { ClubSwatch } from "@/components/club";
import { Icon } from "@/components/icons";
import { Empty } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { chatHeader, MAX_LENGTH, REACTIONS, readChat, REPORT_REASONS } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { TeamMark } from "../../team-up/team-card";
import { mute } from "../actions";
import { Conversation } from "./conversation";

type Props = PageProps<"/chat/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: chatHeader(getDb(), await getViewer(), (await params).slug)?.title ?? "Chat" };
}

export default async function ChatPage({ params }: Props) {
  const v = await getViewer(), { slug } = await params, db = getDb();
  const head = chatHeader(db, v, slug), chat = readChat(db, v, slug);
  const back = <Link href="/chat" aria-label="Back to chats" className="btn-line grid size-11 shrink-0 place-items-center rounded-full lg:hidden"><Icon name="back" /></Link>;
  if (!v || !head || !chat) return (
    <div className="max-w-2xl p-4 lg:p-8">{back}<h1 className="mt-4 mb-5">You can&apos;t open this chat</h1>
      <Empty>It is only for its members, or it does not exist. Members-only and private chats stay closed even for the council.</Empty></div>
  );
  // A phone gives the whole screen to the chat. Wider screens leave room for the top bar.
  return (
    <div className="flex h-dvh flex-col bg-paper md:h-[calc(100dvh-5.5rem)] lg:h-full">
      <header className="flex items-center gap-3 border-b border-line px-3 py-2.5 pt-[max(.625rem,env(safe-area-inset-top))] md:px-5">
        {back}
        {head.club ? <ClubSwatch club={head.club} size={44} /> : head.other ? <Avatar id={head.other.id} name={head.other.name} /> : head.team ? <TeamMark kind={head.team.kind} size={44} /> : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg/6 tracking-tight">{head.title}</h1>
          <p className="truncate text-[.875rem]/5 text-soft">{head.other ? whoLine(head.other) : head.about}</p>
        </div>
        {head.club && <Link href={`/clubs/${head.club.slug}`} className="btn btn-line btn-small">Club</Link>}
        {head.team && <Link href={`/team-up/${head.team.id}`} className="btn btn-line btn-small">Team</Link>}
        {head.other && <Link href={`/people/${head.other.id}`} className="btn btn-line btn-small">Profile</Link>}
        {head.muted !== null && <ActionForm action={mute} quiet><input type="hidden" name="slug" value={slug} /><Submit name="on" value={head.muted ? "0" : "1"} title={head.muted ? "Alerts are off for this chat" : "Turn off alerts for this chat"} className="btn-line size-11 min-h-11 p-0!"><Icon name={head.muted ? "mute" : "bell"} /><span className="sr-only">{head.muted ? "Turn on alerts for this chat" : "Turn off alerts for this chat"}</span></Submit></ActionForm>}
      </header>
      <Conversation key={slug} slug={slug} title={head.title} me={v.user.id} first={chat} reasons={REPORT_REASONS} emojis={REACTIONS} max={MAX_LENGTH} />
    </div>
  );
}
