"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useEffectEvent, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ActionForm, Choice, Submit } from "@/components/form";
import { Icon } from "@/components/icons";
import type { Result } from "@/lib/act";
import type { Chat, ChatMessage, Emoji, Reacted } from "@/lib/chat";
import { clock, longDate } from "@/lib/format";
import { block } from "@/app/people/actions";
import { removeOwn, report } from "../actions";

const day = (m?: ChatMessage) => m?.at.slice(0, 10);

/** Splits messages into runs by one person. A new day or a 10 minute gap starts a new run. */
function runs(list: ChatMessage[]) {
  const out: ChatMessage[][] = [];
  for (const m of list) {
    const run = out.at(-1), prev = run?.at(-1);
    if (run && prev?.user_id === m.user_id && day(prev) === day(m) && Date.parse(m.at) - Date.parse(prev.at) < 600_000) run.push(m);
    else out.push([m]);
  }
  return out;
}

function merge(old: ChatMessage[], add: ChatMessage[]) {
  const known = new Set(old.map(m => m.id));
  return [...old, ...add.filter(m => !known.has(m.id))].sort((a, b) => a.id - b.id);
}

/** Takes messages down, and their text wherever someone replied to them. */
const takeDown = (list: ChatMessage[], gone: (id: number, author: number | null) => boolean) => list.map(m =>
  gone(m.id, m.user_id) && !m.hidden ? { ...m, hidden: 1, body: "", reply: null }
    : m.reply?.name && gone(m.reply.id, m.reply.user_id) ? { ...m, reply: { id: m.reply.id, user_id: null, name: null, body: null } } : m);

/** Adds my reaction, or takes it back. */
function flip(list: Reacted[], id: number, emoji: Emoji): Reacted[] {
  const old = list.find(r => r[0] === id && r[1] === emoji);
  if (!old) return [...list, [id, emoji, 1, 1]];
  return list.map((r): Reacted => (r === old ? [id, emoji, r[2] + (r[3] ? -1 : 1), r[3] ? 0 : 1] : r)).filter(r => r[2] > 0);
}

export function Conversation({ slug, title, me, first, reasons, emojis, max }: {
  slug: string; title: string; me: number; first: Chat; reasons: readonly string[]; emojis: Record<Emoji, string>; max: number;
}) {
  const router = useRouter();
  const [list, setList] = useState(first.messages);
  const [reacted, setReacted] = useState(first.reactions.list);
  const [more, setMore] = useState(first.more);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<Result>(null);
  const [offline, setOffline] = useState(false);
  const [below, setBelow] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const last = useRef(first.messages.at(-1)?.id ?? 0);
  const read = useRef(-1);
  const taps = useRef(0);
  const busy = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  // The log is laid out bottom-up, so scroll position 0 is the newest message and going up is negative.
  const atEnd = () => (log.current?.scrollTop ?? 0) > -80;
  const toEnd = () => { log.current?.scrollTo({ top: 0 }); setBelow(false); };

  function merged(chat: Chat) {
    const gone = new Set(chat.removed), { from, to } = chat.reactions;
    setList(old => takeDown(merge(old, chat.messages), id => gone.has(id)));
    setReacted(old => [...old.filter(r => r[0] < from || r[0] > to), ...chat.reactions.list]);
  }
  async function receive(chat: Chat, jump = false) {
    merged(chat);
    const newest = chat.messages.at(-1)?.id ?? 0;
    if (newest <= last.current) return;
    last.current = newest;
    if (jump || atEnd()) toEnd(); else setBelow(true);
    if (!(await seen())) router.refresh(); // keeps the last message in the chat list current
  }

  /** Tells the server how far I have read, when the newest message is really on screen. True if that changed a count, which is then refreshed. */
  async function seen() {
    if (document.hidden || !atEnd() || read.current >= last.current) return false;
    const before = read.current;
    read.current = last.current;
    try {
      const r = await fetch(url(""), { method: "PUT", body: JSON.stringify({ seen: read.current }) });
      const changed = r.ok && (await r.json()) === true;
      if (changed) router.refresh();
      return changed;
    } catch { read.current = before; return false; } // the next poll tries again
  }

  const url = (query: string) => `/api/chat/${slug}?${query}`;

  // shortcut: polling, move to realtime when Postgres/Supabase is used
  const poll = useEffectEvent(async () => {
    if (document.hidden || busy.current) return;
    busy.current = true;
    const at = taps.current;
    try {
      const r = await fetch(url(`after=${last.current}`), { signal: AbortSignal.timeout(15_000) });
      if (r.status === 403) router.refresh();
      // An answer from before my own tap would undo it on screen for a moment. The next poll brings the rest.
      else if (r.ok && at === taps.current) { await receive(await r.json()); await seen(); }
      setOffline(!r.ok);
    } catch { setOffline(true); }
    busy.current = false;
  });
  useEffect(() => {
    const now = () => { poll(); }, timer = setInterval(now, 3000);
    now();
    document.addEventListener("visibilitychange", now);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", now); };
  }, []);

  async function older() {
    try {
      const r = await fetch(url(`before=${list[0].id}`));
      if (!r.ok) throw r;
      const chat: Chat = await r.json();
      merged(chat);
      setMore(chat.more);
    } catch { setNote({ error: "Older messages did not load. Please try again." }); }
  }

  async function send() {
    if (sending || !text.trim()) return;
    setSending(true);
    try {
      const r = await fetch(url(`after=${last.current}`), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: text, reply_to: target?.id }) });
      const d = await r.json();
      if (r.ok) { setText(""); setReplyTo(null); setNote(null); receive(d, true); } else setNote({ error: `Not sent. ${d.error}` });
    } catch { setNote({ error: "Not sent. Check your connection and send it again. Your message is still here." }); }
    setSending(false);
  }

  async function react(id: number, emoji: Emoji) {
    setMenu(null);
    taps.current++;
    setReacted(l => flip(l, id, emoji));
    try {
      const r = await fetch(url(`after=${last.current}`), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, emoji }) });
      const d = await r.json();
      if (r.ok) return void receive(d);
      setNote({ error: d.error });
    } catch { setNote({ error: "Your reaction was not saved. Check your connection and try again." }); }
    setReacted(l => flip(l, id, emoji));
  }

  function jumpTo(id: number) {
    const el = document.getElementById(`m${id}`), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
    if (!still) el?.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 500, delay: 300, easing: "ease-in-out" });
  }

  /** Runs an action from a message menu. When it works, updates the list on this screen and closes the menu. */
  const apply = (action: typeof block, change: (list: ChatMessage[]) => ChatMessage[]) => async (prev: Result, form: FormData) => {
    const r = await action(prev, form);
    if (r?.ok) { setList(change); setMenu(null); setNote(r); log.current?.focus(); }
    return r;
  };

  const groups = runs(list), reactions = Map.groupBy(reacted, r => r[0]), order = Object.keys(emojis) as Emoji[];
  // Looked up each time, so a message that is taken down is no longer being replied to.
  const target = list.find(m => m.id === replyTo && !m.hidden);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={log} role="log" aria-label={`Messages in ${title}`} tabIndex={0} onScroll={() => { if (below && atEnd()) setBelow(false); }}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain focus-visible:-outline-offset-3">
        <div className="px-3 pt-3 pb-2 md:px-5">
          {more && <p className="p-3 text-center"><button type="button" className="btn btn-line btn-small" onClick={older}>Show older messages</button></p>}
          {!list.length && <p className="py-10 text-center text-soft">No messages yet. Write the first one.</p>}
          {groups.map((run, i) => {
            const m0 = run[0], mine = m0.user_id === me;
            return (
              <Fragment key={m0.id}>
                {day(m0) !== day(groups[i - 1]?.[0]) && <h2 className="my-4 text-center text-[.8125rem] font-semibold tracking-normal text-soft">{longDate(m0.at)}</h2>}
                <div className={`mb-3.5 flex gap-2.5 ${mine ? "justify-end" : ""}`}>
                  {!mine && <span className={run.some(m => m.id === menu) ? "mt-7" : "self-end"}><Avatar id={m0.user_id} name={m0.name} size={34} /></span>}
                  <div className={`flex max-w-[min(84%,34rem)] min-w-0 flex-col ${mine ? "items-end" : "items-start"}`}>
                    <p className="mb-1 flex flex-wrap items-center gap-x-2 px-3 text-[.8125rem] text-soft">
                      {mine ? <span className="sr-only">You</span> : <Link href={`/people/${m0.user_id}`} className="font-semibold text-ink">{m0.name}</Link>}
                      {m0.label && <span className="tag min-h-5 px-2 text-xs">{m0.label}</span>}
                      <time dateTime={`${m0.at}+05:30`}>{clock(m0.at)}</time>
                    </p>
                    {run.map((m, j) => {
                      // Corners between messages of one person are tighter, so the run reads as one block.
                      const top = j > 0, end = j < run.length - 1;
                      const corners = mine ? `${top ? "rounded-tr-md" : ""} ${end ? "rounded-br-md" : ""}` : `${top ? "rounded-tl-md" : ""} ${end ? "rounded-bl-md" : ""}`;
                      return (
                        <div key={m.id} className={`group/m mb-0.5 flex w-full flex-col ${mine ? "items-end" : "items-start"}`}>
                          <div className={`flex max-w-full items-center ${mine ? "flex-row-reverse" : ""}`}>
                            <div id={`m${m.id}`} tabIndex={-1} className={`min-w-0 rounded-[1.375rem] px-4 py-2.5 wrap-anywhere whitespace-pre-wrap ${corners} ${m.hidden ? "text-soft italic ring-1 ring-line ring-inset" : mine ? "bg-ink text-paper" : "bg-wash"}`}>
                              {m.reply && <Quoted q={m.reply} me={me} className={mine ? "bg-paper/15" : "bg-ink/7"} jump={list.some(x => x.id === m.reply!.id) ? jumpTo : undefined} />}
                              {m.hidden ? "Message removed" : m.body}
                            </div>
                            {!m.hidden && (
                              <button type="button" aria-expanded={menu === m.id} aria-label={mine ? "Options for your message" : `Options for this message from ${m.name}`}
                                onClick={() => setMenu(menu === m.id ? null : m.id)} className="grid size-11 shrink-0 place-items-center rounded-full text-soft opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/m:opacity-70">
                                <svg aria-hidden width="18" height="18" viewBox="0 0 20 20" fill="currentColor"><circle cx="4" cy="10" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="16" cy="10" r="1.6" /></svg>
                              </button>
                            )}
                          </div>
                          {!m.hidden && reactions.has(m.id) && (
                            <div className="relative -mt-1.5 mb-1.5 flex flex-wrap gap-0.5 px-2">
                              {reactions.get(m.id)!.toSorted((a, b) => order.indexOf(a[1]) - order.indexOf(b[1])).map(([, e, n, my]) => (
                                <button key={e} type="button" aria-label={`${emojis[e]}, ${n}${my ? ", you reacted" : ""}`} onClick={() => react(m.id, e)}
                                  className={`relative flex h-8 min-w-12 items-center justify-center gap-1 rounded-full border-2 border-paper px-2 text-[.8125rem] font-bold transition-[scale] duration-300 ease-spring [animation:rise_.4s_var(--ease-spring)] after:absolute after:inset-x-0 after:-inset-y-2 active:scale-88 ${my ? "bg-marker text-on-marker" : "bg-wash"}`}>
                                  <span className="text-base/none">{e}</span>{n}
                                </button>
                              ))}
                            </div>
                          )}
                          {menu === m.id && (
                            <Menu m={m} mine={mine} emojis={emojis} reasons={reasons} react={e => react(m.id, e)} close={() => setMenu(null)}
                              reply={() => { setReplyTo(m.id); setMenu(null); box.current?.focus(); }}
                              remove={apply(removeOwn, l => takeDown(l, id => id === m.id))}
                              block={apply(block, l => takeDown(l.filter(x => x.user_id !== m.user_id), (_, author) => author === m.user_id))} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>

      <form className="relative px-3 pt-1.5 pb-[max(.75rem,env(safe-area-inset-bottom))] md:px-5 md:pb-5" onSubmit={e => { e.preventDefault(); send(); }}>
        {below && <button type="button" onClick={() => { toEnd(); log.current?.focus(); }} className="btn btn-small absolute bottom-full left-1/2 mb-3 -translate-x-1/2 shadow-xl">New messages</button>}
        <p role="status" className={`mb-2 px-3 font-semibold empty:hidden ${note?.ok && !offline ? "text-good" : "text-alert"}`}>{offline ? "Can't reach the chat right now. Trying again." : note?.error ?? note?.ok}</p>
        {target && (
          <div className="mb-2 flex items-center gap-2 rounded-[1.375rem] bg-wash py-1.5 pr-1.5 pl-4.5 [animation:rise_.3s_var(--ease-out)]">
            <p className="min-w-0 flex-1 text-[.9375rem]/5"><b className="block truncate font-semibold">Replying to {target.user_id === me ? "yourself" : target.name}</b><span className="block truncate text-soft">{target.body}</span></p>
            <button type="button" aria-label="Cancel reply" onClick={() => { setReplyTo(null); box.current?.focus(); }} className="grid size-11 shrink-0 place-items-center rounded-full transition-[scale,background-color] duration-300 ease-spring hover:bg-ink/7 active:scale-90">
              <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
            </button>
          </div>
        )}
        <div className="relative">
          <textarea ref={box} aria-label={`Message to ${title}`} rows={1} maxLength={max} placeholder="Write a message" className="input field-sizing-content block max-h-40 min-h-13 resize-none rounded-[1.625rem] py-3.5 pr-15 pl-5"
            value={text} readOnly={sending} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === "Escape") setReplyTo(null); if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button aria-label="Send" className="btn absolute right-1 bottom-1 size-11 min-h-0 p-0" disabled={sending || !text.trim()}><Icon name="send" /></button>
        </div>
        {text.length > max - 100 && <p className="hint mt-1 px-3">{text.length} of {max} characters</p>}
      </form>
    </div>
  );
}

/** One line of the message that was replied to. A tap goes there when it is on this screen. */
function Quoted({ q, me, className, jump }: { q: NonNullable<ChatMessage["reply"]>; me: number; className: string; jump?: (id: number) => void }) {
  const look = `-mx-2 -mt-1 mb-1.5 block w-[calc(100%+1rem)] rounded-2xl px-3 py-2 text-left text-[.9375rem]/5 ${className}`;
  if (!q.name) return <span className={`${look} italic opacity-80`}>Message removed</span>;
  const inside = <><b className="block truncate font-semibold">{q.user_id === me ? "You" : q.name}</b><span className="block truncate opacity-80">{q.body}</span></>;
  return jump ? <button type="button" onClick={() => jump(q.id)} className={`${look} transition-[scale] duration-300 ease-spring active:scale-97`}><span className="sr-only">Go to the message this answers. </span>{inside}</button> : <span className={look}>{inside}</span>;
}

type Action = (prev: Result, form: FormData) => Promise<Result>;
/** What can be done with a message: react and reply first, everything serious after that. */
function Menu({ m, mine, emojis, reasons, react, reply, remove, block, close }: {
  m: ChatMessage; mine: boolean; emojis: Record<Emoji, string>; reasons: readonly string[]; react: (e: Emoji) => void; reply: () => void; remove: Action; block: Action; close: () => void;
}) {
  const [serious, setSerious] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.scrollIntoView({ block: "nearest" }); }, [serious]);
  return (
    <div ref={panel} className={`grid w-full max-w-sm gap-2 py-2 ${mine ? "justify-items-end" : "justify-items-start"}`} onKeyDown={e => { if (e.key === "Escape") close(); }}>
      <div role="group" aria-label="React" className="flex rounded-full bg-paper p-1 shadow-[0_.5rem_2rem_rgb(10_14_30/.18)] ring-1 ring-line [animation:rise_.35s_var(--ease-spring)]">
        {(Object.keys(emojis) as Emoji[]).map((e, i) => (
          <button key={e} type="button" aria-label={emojis[e]} onClick={() => react(e)} style={{ animationDelay: `${i * 35}ms` }}
            className="grid size-12 place-items-center rounded-full text-[1.625rem]/none transition-[scale,background-color] duration-300 ease-spring [animation:rise_.45s_var(--ease-spring)_backwards] hover:scale-120 active:scale-90">{e}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-line btn-small" onClick={reply}>Reply</button>
        {mine ? <ActionForm action={remove}><input type="hidden" name="id" value={m.id} /><Submit className="btn-danger btn-small">Delete</Submit></ActionForm>
          : <button type="button" aria-expanded={serious} className="btn btn-line btn-small" onClick={() => setSerious(!serious)}>Report or block</button>}
      </div>
      {serious && (
        <div className="grid w-full gap-5 rounded-card bg-wash p-4 [animation:rise_.3s_var(--ease-out)]">
          <Report id={m.id} reasons={reasons} />
          <ActionForm action={block} className="border-t border-line pt-4">
            <input type="hidden" name="id" value={m.user_id} />
            <p className="hint mb-2">You will not see messages from {m.name}, and they can&apos;t connect with you.</p>
            <Submit className="btn-danger w-full">Block this person</Submit>
          </ActionForm>
        </div>
      )}
    </div>
  );
}

function Report({ id, reasons }: { id: number; reasons: readonly string[] }) {
  const [reason, setReason] = useState("");
  return (
    <ActionForm action={report} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <Choice label="Report this message" name="reason" value={reason} onChange={e => setReason(e.target.value)} required hint="The student council will see this message and your reason.">
        <option value="" disabled>Choose a reason</option>
        {reasons.map(r => <option key={r}>{r}</option>)}
      </Choice>
      {reason === reasons[0] && (
        <p className="rounded-inner bg-alert/10 px-4 py-3">For ragging, you can also call the national anti-ragging helpline <a className="link whitespace-nowrap" href="tel:18001805522">1800-180-5522</a> or
          complain at <a className="link" href="https://www.antiragging.in" target="_blank" rel="noreferrer">antiragging.in</a>.</p>
      )}
      <Submit>Send report</Submit>
    </ActionForm>
  );
}
