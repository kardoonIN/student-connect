import type { NextRequest } from "next/server";
import { transact, UserError } from "@/lib/act";
import { getViewer } from "@/lib/auth";
import { channelFor, markRead, NO_CHAT, readChat, sendMessage, toggleReaction } from "@/lib/chat";
import { getDb } from "@/lib/db";

type Ctx = RouteContext<"/api/chat/[slug]">;
const idFrom = (req: NextRequest, name: string) => {
  const id = Number(req.nextUrl.searchParams.get(name) ?? undefined);
  return Number.isSafeInteger(id) ? id : undefined;
};
const refused = () => Response.json({ error: NO_CHAT }, { status: 403 });

/** Messages after or before an id. The open chat asks for this every few seconds. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const chat = readChat(getDb(), await getViewer(), (await ctx.params).slug, { after: idFrom(req, "after"), before: idFrom(req, "before") });
  return chat ? Response.json(chat) : refused();
}

/** Runs a change for a person who may use this chat. Answers with what the change returns, or with everything new in the chat. */
const change = (fn: typeof markRead | typeof sendMessage) => async (req: NextRequest, ctx: Ctx) => {
  const v = await getViewer(), { slug } = await ctx.params, db = getDb();
  if (!v || !channelFor(db, v, slug)) return refused();
  const input = await req.json().catch(() => null);
  try {
    const changed = transact(db, () => fn(db, v, slug, input ?? {}));
    return Response.json(changed ?? readChat(db, v, slug, { after: idFrom(req, "after") ?? 0 }));
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
};
export const POST = change(sendMessage);
/** Adds or takes back a reaction. */
export const PATCH = change(toggleReaction);
/** Remembers what has been read. */
export const PUT = change(markRead);
