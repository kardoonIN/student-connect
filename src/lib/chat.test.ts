import { beforeEach, describe, expect, it } from "vitest";
import * as chat from "./chat";
import { all, one, openDb, run, type DB, type Message } from "./db";
import * as people from "./people";
import { loadViewer } from "./permissions";

let db: DB;
const who = (name: string) => loadViewer(db, one<{ id: number }>(db, "select id from users where name = ?", name)!.id)!;
const form = (o: Record<string, string | number>) => { const f = new FormData(); for (const k in o) f.set(k, String(o[k])); return f; };
const say = (name: string, slug: string, body: string) => { chat.sendMessage(db, who(name), slug, { body }); return one<Message>(db, "select * from messages order by id desc limit 1")!; };
const bodies = (name: string, slug: string) => chat.readChat(db, who(name), slug)?.messages.map(m => m.body);
/** A private talk between Riya and Arjun, asked by Riya. Returns its slug. */
const ask = () => { people.requestTalk(db, who("Riya Sharma"), form({ id: who("Arjun Verma").user.id })); return people.talkRequests(db, who("Arjun Verma"))[0].slug; };
beforeEach(() => { db = openDb(":memory:"); });

describe("who can use a channel", () => {
  it.each([
    ["sargam-members", ["Arjun Verma", "Dev Mishra", "Karan Singh", "Aditi Rao", "Mohit Saxena", "Platform Admin", "Pooja Yadav"]],
    ["year-1", ["Riya Sharma", "Karan Singh", "Aditi Rao", "Platform Admin", "Pooja Yadav"]],
    ["general", ["Pooja Yadav"]],
  ])("%s refuses reading, polling, writing, reporting and deleting", (slug, outsiders) => {
    const channel = one<{ id: number }>(db, "select id from channels where slug = ?", slug)!.id;
    run(db, "insert into messages (channel_id, user_id, body) values (?, 5, 'secret')", channel);
    const m = one<Message>(db, "select * from messages order by id desc limit 1")!;
    for (const name of outsiders) {
      const v = who(name);
      expect(chat.readChat(db, v, slug), name).toBeNull();
      expect(chat.readChat(db, v, slug, { after: 0 }), name).toBeNull();
      expect(chat.readChat(db, v, slug, { before: 999 }), name).toBeNull();
      expect(chat.chatHeader(db, v, slug), name).toBeNull();
      expect(chat.channelList(db, v).some(c => c.slug === slug), name).toBe(false);
      expect(() => chat.sendMessage(db, v, slug, { body: "hi" }), name).toThrow(chat.NO_CHAT);
      expect(() => chat.reportMessage(db, v, form({ id: m.id, reason: "Spam or scam" })), name).toThrow(chat.NO_CHAT);
      expect(() => chat.deleteMessage(db, v, form({ id: m.id })), name).toThrow(chat.NO_CHAT);
    }
    expect(chat.readChat(db, null, slug)).toBeNull();
  });
  it("a member reads and writes in the members' channel until the role ends", () => {
    say("Riya Sharma", "sargam-members", "See you there");
    expect(bodies("Neha Gupta", "sargam-members")).toContain("See you there");
    run(db, "update roles set ends_at = datetime('now', '-1 minute') where user_id = ?", who("Riya Sharma").user.id);
    expect(bodies("Riya Sharma", "sargam-members")).toBeUndefined();
  });
});

describe("private talks", () => {
  it("cannot be used while the request waits, or after it is declined", () => {
    const slug = ask();
    for (const name of ["Riya Sharma", "Arjun Verma"]) {
      expect(bodies(name, slug)).toBeUndefined();
      expect(() => say(name, slug, "hi")).toThrow(chat.NO_CHAT);
    }
    people.answerTalk(db, who("Arjun Verma"), form({ slug, answer: "decline" }));
    expect(bodies("Riya Sharma", slug)).toBeUndefined();
  });
  it("opens for those two only, not for the council or the platform admin", () => {
    const slug = ask();
    people.answerTalk(db, who("Arjun Verma"), form({ slug, answer: "accept" }));
    const m = say("Riya Sharma", slug, "Hello Arjun");
    expect(bodies("Arjun Verma", slug)).toEqual(["Hello Arjun"]);
    expect(chat.chatHeader(db, who("Arjun Verma"), slug)?.title).toBe("Riya Sharma");
    for (const name of ["Aditi Rao", "Platform Admin", "Neha Gupta"]) {
      expect(bodies(name, slug)).toBeUndefined();
      expect(() => say(name, slug, "hi")).toThrow(chat.NO_CHAT);
      expect(() => chat.reportMessage(db, who(name), form({ id: m.id, reason: "Spam or scam" }))).toThrow(chat.NO_CHAT);
    }
  });
  it("closes for writing on both sides after a block", () => {
    const slug = ask();
    people.answerTalk(db, who("Arjun Verma"), form({ slug, answer: "accept" }));
    people.blockPerson(db, who("Arjun Verma"), form({ id: who("Riya Sharma").user.id }));
    expect(() => say("Riya Sharma", slug, "hi")).toThrow(/closed/);
    expect(() => say("Arjun Verma", slug, "hi")).toThrow(/closed/);
  });
});

describe("messages", () => {
  it("leaves out people the reader blocked, on every kind of read and in the list", () => {
    const riya = who("Riya Sharma"), m = say("Arjun Verma", "general", "Rude words");
    people.blockPerson(db, riya, form({ id: m.user_id }));
    expect(bodies("Riya Sharma", "general")).toEqual([]);
    expect(chat.readChat(db, riya, "general", { after: 0 })!.messages).toEqual([]);
    expect(chat.readChat(db, riya, "general", { before: m.id + 1 })!.messages).toEqual([]);
    expect(chat.channelList(db, riya).find(c => c.slug === "general")!.last_body).toBeNull();
    expect(bodies("Dev Mishra", "general")).toEqual(["Rude words"]);
  });
  it("never sends the text of a removed message, and tells open screens about it", () => {
    const m = say("Arjun Verma", "general", "Wrong chat, sorry");
    expect(() => chat.deleteMessage(db, who("Riya Sharma"), form({ id: m.id }))).toThrow(/only your own/);
    expect(() => chat.deleteMessage(db, who("Aditi Rao"), form({ id: m.id }))).toThrow(/only your own/);
    chat.deleteMessage(db, who("Arjun Verma"), form({ id: m.id }));
    const seen = chat.readChat(db, who("Riya Sharma"), "general")!;
    expect(seen.messages[0]).toMatchObject({ hidden: 1, body: "" });
    expect(chat.readChat(db, who("Riya Sharma"), "general", { after: m.id })!.removed).toContain(m.id);
    expect(chat.channelList(db, who("Riya Sharma")).find(c => c.slug === "general")!.last_body).toBe("Message removed");
  });
  it("pages back 50 at a time, oldest first, and polls only what is new", () => {
    const c = one<{ id: number }>(db, "select id from channels where slug = 'general'")!.id;
    for (let i = 1; i <= 60; i++) run(db, "insert into messages (channel_id, user_id, body, created_at) values (?, 7, ?, '2026-01-01 10:00:00')", c, `m${i}`);
    const v = who("Riya Sharma"), now = chat.readChat(db, v, "general")!;
    expect([now.messages.length, now.more, now.messages[0].body, now.messages[49].body]).toEqual([50, true, "m11", "m60"]);
    const old = chat.readChat(db, v, "general", { before: now.messages[0].id })!;
    expect([old.messages.length, old.more, old.messages[0].body]).toEqual([10, false, "m1"]);
    expect(chat.readChat(db, v, "general", { after: now.messages[48].id })!.messages.map(m => m.body)).toEqual(["m60"]);
    expect(now.messages[0].at).toBe("2026-01-01T15:30");
  });
  it("stops the ninth message in 20 seconds, and lets the person write again later", () => {
    run(db, "update messages set created_at = datetime('now', '-1 day')"); // sample messages do not count
    for (let i = 0; i < 8; i++) say("Riya Sharma", i % 2 ? "general" : "ask-seniors", `m${i}`);
    expect(() => say("Riya Sharma", "general", "too many")).toThrow(/very fast/);
    say("Arjun Verma", "general", "others are fine");
    run(db, "update messages set created_at = datetime('now', '-21 seconds')");
    say("Riya Sharma", "general", "later");
  });
  it("refuses empty and very long text", () => {
    expect(() => say("Riya Sharma", "general", "   ")).toThrow(/Write a message/);
    expect(() => chat.sendMessage(db, who("Riya Sharma"), "general", {})).toThrow(/Write a message/);
    expect(() => say("Riya Sharma", "general", "x".repeat(1001))).toThrow(/1000/);
  });
  it("labels alumni, council posts, and coordinators only in their own club", () => {
    const label = (name: string, slug: string) => { say(name, slug, "hi"); return chat.readChat(db, who("Riya Sharma"), slug)!.messages.at(-1)!.label; };
    expect(label("Karan Singh", "general")).toBe("Alumni 2024");
    expect(label("Aditi Rao", "general")).toBe("General Secretary, Arts and Cultural");
    expect(label("Neha Gupta", "sargam")).toBe("Coordinator");
    expect(label("Neha Gupta", "robotics")).toBeNull();
  });
});

describe("reports", () => {
  const report = (name: string, id: number) => chat.reportMessage(db, who(name), form({ id, reason: "Ragging or harassment" }));
  it("can be sent once per person, not for one's own message, and only with a listed reason", () => {
    const m = say("Arjun Verma", "general", "bad");
    report("Riya Sharma", m.id);
    expect(() => report("Riya Sharma", m.id)).toThrow(/already/);
    expect(() => report("Arjun Verma", m.id)).toThrow(/your own/);
    expect(() => chat.reportMessage(db, who("Dev Mishra"), form({ id: m.id, reason: "I dislike it" }))).toThrow(/Choose a reason/);
  });
  it("are decided only by the council, and never about one's own message", () => {
    const m = say("Aditi Rao", "general", "from the council");
    report("Riya Sharma", m.id);
    for (const name of ["Riya Sharma", "Neha Gupta", "Karan Singh", "Pooja Yadav"]) expect(() => chat.decideReport(db, who(name), m.id, true), name).toThrow(/permission/);
    expect(() => chat.decideReport(db, who("Aditi Rao"), m.id, false)).toThrow(/your own/);
    expect(one(db, "select 1 from reports where status != 'open'")).toBeUndefined();
  });
  it("close together, hide the message, go on record and tell every reporter", () => {
    const m = say("Arjun Verma", "general", "bad");
    report("Riya Sharma", m.id); report("Dev Mishra", m.id);
    chat.decideReport(db, who("Mohit Saxena"), m.id, true);
    expect(all(db, "select status, decided_by from reports")).toEqual([{ status: "removed", decided_by: 2 }, { status: "removed", decided_by: 2 }]);
    expect(one<Message>(db, "select * from messages where id = ?", m.id)!.hidden).toBe(1);
    expect(all(db, "select 1 from audit_log where actor_id = 2 and target = ?", `message ${m.id}`)).toHaveLength(1);
    expect(all<{ user_id: number }>(db, "select user_id from notifications where text like '%you reported%' order by user_id").map(n => n.user_id)).toEqual([4, 6]);
    expect(() => chat.decideReport(db, who("Aditi Rao"), m.id, false)).toThrow(/already decided/);
  });
  it("keep the message when the council finds nothing wrong", () => {
    const m = say("Arjun Verma", "general", "fine");
    report("Riya Sharma", m.id);
    chat.decideReport(db, who("Aditi Rao"), m.id, false);
    expect(bodies("Riya Sharma", "general")).toEqual(["fine"]);
  });
});

const idOf = (name: string) => who(name).user.id;
const seenBy = (name: string, slug: string) => chat.markRead(db, who(name), slug, { seen: Number.MAX_SAFE_INTEGER });
const unread = (name: string, slug: string) => chat.channelList(db, who(name)).find(c => c.slug === slug)!.unread;
const react = (name: string, slug: string, id: number, emoji = "🔥") => chat.toggleReaction(db, who(name), slug, { id, emoji });
const reactions = (name: string, slug: string, o = {}) => chat.readChat(db, who(name), slug, o)!.reactions.list;
const replyTo = (name: string, slug: string, id: number, body = "Reply") => { chat.sendMessage(db, who(name), slug, { body, reply_to: id }); return chat.readChat(db, who(name), slug)!.messages.at(-1)!; };
const chatAlerts = (name: string) => all<{ text: string; link: string; read: number }>(db, "select text, link, read from notifications where user_id = ? and link like '/chat/%' order by id", idOf(name));
const connect = () => { const slug = ask(); people.answerTalk(db, who("Arjun Verma"), form({ slug, answer: "accept" })); run(db, "delete from notifications"); return slug; };
const GROUP = "group-sample-6"; // Riya's team
const joinGroup = (name: string) => run(db, "insert into team_members (team_id, user_id, status) values (1, ?, 'in')", idOf(name));
/** Makes the sample messages older than the 3 days that count for a chat nobody opened. */
const age = () => run(db, "update messages set created_at = datetime('now', '-4 days')");

describe("a team's group chat", () => {
  it("is only for people who are in, not for those who asked, were declined or left, and not for the council", () => {
    joinGroup("Dev Mishra");
    const m = say("Riya Sharma", GROUP, "plan");
    react("Dev Mishra", GROUP, m.id);
    for (const [name, status] of [["Arjun Verma", "asked"], ["Karan Singh", "declined"], ["Neha Gupta", "left"]]) run(db, "insert into team_members (team_id, user_id, status) values (1, ?, ?)", idOf(name), status);
    for (const name of ["Arjun Verma", "Karan Singh", "Neha Gupta", "Aditi Rao", "Mohit Saxena", "Platform Admin", "Pooja Yadav"]) {
      expect(chat.readChat(db, who(name), GROUP), name).toBeNull();
      expect(chat.chatHeader(db, who(name), GROUP), name).toBeNull();
      expect(chat.channelList(db, who(name)).some(c => c.slug === GROUP), name).toBe(false);
      expect(() => say(name, GROUP, "hi"), name).toThrow(chat.NO_CHAT);
      expect(() => chat.sendMessage(db, who(name), GROUP, { body: "hi", reply_to: m.id }), name).toThrow(chat.NO_CHAT);
      expect(() => react(name, GROUP, m.id), name).toThrow(chat.NO_CHAT);
      expect(() => react(name, "general", m.id), name).toThrow(chat.NO_CHAT);
      expect(() => seenBy(name, GROUP), name).toThrow(chat.NO_CHAT);
    }
    expect(chat.channelList(db, who("Dev Mishra")).find(c => c.slug === GROUP)).toMatchObject({ group: "Teams and plans", team: "Hackathon", unread: 1 });
    expect(chat.chatHeader(db, who("Dev Mishra"), GROUP)!.team).toEqual({ id: 1, kind: "Hackathon" });
  });
});

describe("unread", () => {
  it("counts messages from others until they are read, and never my own", () => {
    seenBy("Riya Sharma", "general");
    say("Riya Sharma", "general", "mine"); const m = say("Arjun Verma", "general", "one"); say("Arjun Verma", "general", "two");
    expect(unread("Riya Sharma", "general")).toBe(2);
    expect(chat.markRead(db, who("Riya Sharma"), "general", { seen: m.id })).toBe(true);
    expect(unread("Riya Sharma", "general")).toBe(1);
    expect(seenBy("Riya Sharma", "general")).toBe(true);
    expect(seenBy("Riya Sharma", "general")).toBe(false);
    chat.markRead(db, who("Riya Sharma"), "general", { seen: 0 });
    expect(unread("Riya Sharma", "general")).toBe(0);
    expect(unread("Dev Mishra", "general")).toBe(3);
  });
  it("leaves out blocked people and removed messages", () => {
    const m = say("Arjun Verma", "general", "one"), n = say("Dev Mishra", "general", "two");
    people.blockPerson(db, who("Riya Sharma"), form({ id: m.user_id }));
    expect(unread("Riya Sharma", "general")).toBe(1);
    chat.deleteMessage(db, who("Dev Mishra"), form({ id: n.id }));
    expect(unread("Riya Sharma", "general")).toBe(0);
  });
  it("counts only the last 3 days in a chat I never opened, and everything after I opened it", () => {
    say("Arjun Verma", "general", "old"); age(); say("Arjun Verma", "general", "new");
    expect(unread("Riya Sharma", "general")).toBe(1);
    seenBy("Riya Sharma", "general"); say("Arjun Verma", "general", "later"); age();
    expect(unread("Riya Sharma", "general")).toBe(1);
  });
  it("a look into an empty chat counts as opened", () => {
    seenBy("Riya Sharma", "lost-and-found"); say("Arjun Verma", "lost-and-found", "keys"); age();
    expect(unread("Riya Sharma", "lost-and-found")).toBe(1);
  });
  it("the number on the tab is the same as the list shows for the chats that matter", () => {
    joinGroup("Dev Mishra"); const talk = connect();
    for (const [name, slug] of [["Riya Sharma", talk], ["Riya Sharma", GROUP], ["Arjun Verma", "general"], ["Arjun Verma", "robotics"], ["Neha Gupta", "sargam-members"], ["Dev Mishra", "robotics-members"], ["Arjun Verma", "year-1"], ["Karan Singh", "alumni"]]) say(name, slug, "hi");
    const matters = (c: chat.ChannelRow) => ["Private chats", "Teams and plans", "Campus", "My class"].includes(c.group) || c.slug.endsWith("-members");
    for (const { name } of all<{ name: string }>(db, "select name from users where verified = 1"))
      expect(chat.unreadChats(db, who(name)), name).toBe(chat.channelList(db, who(name)).filter(c => c.unread && matters(c)).length);
    expect(chat.unreadChats(db, who("Arjun Verma"))).toBe(2); // the private chat and ask-seniors
    expect(chat.unreadChats(db, who("Pooja Yadav"))).toBe(0);
    expect(chat.unreadChats(db, null)).toBe(0);
    seenBy("Arjun Verma", talk);
    expect(chat.unreadChats(db, who("Arjun Verma"))).toBe(1);
  });
});

describe("replies", () => {
  it("carry the name and the start of the original", () => {
    const m = say("Arjun Verma", "general", "x".repeat(300));
    expect(replyTo("Riya Sharma", "general", m.id).reply).toEqual({ id: m.id, user_id: m.user_id, name: "Arjun Verma", body: "x".repeat(140) });
  });
  it("cannot point to another chat, a removed message, someone I blocked, or nothing", () => {
    const secret = say("Neha Gupta", "sargam-members", "secret"), m = say("Arjun Verma", "general", "one"), gone = say("Dev Mishra", "general", "two");
    chat.deleteMessage(db, who("Dev Mishra"), form({ id: gone.id }));
    people.blockPerson(db, who("Riya Sharma"), form({ id: m.user_id }));
    for (const id of [secret.id, gone.id, m.id, 99999]) expect(() => replyTo("Riya Sharma", "general", id), String(id)).toThrow(/no longer here/);
  });
  it("show nothing of an original that is removed or by someone the reader blocked", () => {
    const m = say("Arjun Verma", "general", "Rude words"), r = replyTo("Dev Mishra", "general", m.id, "Please stop");
    const empty = { id: m.id, user_id: null, name: null, body: null }, last = (name: string, o = {}) => chat.readChat(db, who(name), "general", o)!;
    people.blockPerson(db, who("Riya Sharma"), form({ id: m.user_id }));
    for (const o of [{}, { after: m.id }, { before: r.id + 1 }]) {
      expect(last("Riya Sharma", o).messages.at(-1)!.reply).toEqual(empty);
      expect(JSON.stringify(last("Riya Sharma", o))).not.toMatch(/Rude|Arjun/);
    }
    expect(last("Neha Gupta").messages.at(-1)!.reply!.body).toBe("Rude words");
    chat.deleteMessage(db, who("Arjun Verma"), form({ id: m.id }));
    expect(JSON.stringify(last("Neha Gupta"))).not.toMatch(/Rude/);
    expect(last("Neha Gupta").messages.at(-1)!.reply).toEqual(empty);
    chat.deleteMessage(db, who("Dev Mishra"), form({ id: r.id }));
    expect(last("Neha Gupta").messages.at(-1)).toMatchObject({ hidden: 1, reply: null });
  });
});

describe("reactions", () => {
  it("add up, show which are mine, and go away on the second tap", () => {
    const m = say("Arjun Verma", "general", "hi");
    react("Riya Sharma", "general", m.id); react("Dev Mishra", "general", m.id); react("Dev Mishra", "general", m.id, "👍");
    expect(reactions("Riya Sharma", "general")).toEqual(expect.arrayContaining([[m.id, "🔥", 2, 1], [m.id, "👍", 1, 0]]));
    react("Riya Sharma", "general", m.id);
    expect(reactions("Riya Sharma", "general")).toEqual(expect.arrayContaining([[m.id, "🔥", 1, 0]]));
  });
  it("are only the listed ones, on messages of the same chat that are still there", () => {
    const m = say("Arjun Verma", "general", "hi");
    for (const e of ["💩", "", "🔥🔥", "constructor"]) expect(() => react("Riya Sharma", "general", m.id, e), e).toThrow(/Choose one/);
    expect(() => react("Riya Sharma", "ask-seniors", m.id)).toThrow(chat.NO_CHAT);
    chat.deleteMessage(db, who("Arjun Verma"), form({ id: m.id }));
    expect(() => react("Riya Sharma", "general", m.id)).toThrow(/removed/);
    expect(reactions("Riya Sharma", "general")).toEqual([]);
  });
  it("come with every poll for the latest 50 messages, without those of blocked people", () => {
    const m = say("Dev Mishra", "general", "hi"), newest = say("Dev Mishra", "general", "there");
    react("Arjun Verma", "general", m.id);
    const poll = chat.readChat(db, who("Riya Sharma"), "general", { after: newest.id })!;
    expect(poll.messages).toEqual([]);
    expect(poll.reactions).toMatchObject({ from: m.id, list: [[m.id, "🔥", 1, 0]] });
    people.blockPerson(db, who("Riya Sharma"), form({ id: idOf("Arjun Verma") }));
    expect(reactions("Riya Sharma", "general", { after: newest.id })).toEqual([]);
  });
  it("close with a private talk after a block, and stop after 20 quick taps", () => {
    const slug = connect(), m = say("Riya Sharma", slug, "hi"), open = say("Riya Sharma", "general", "hi");
    people.blockPerson(db, who("Riya Sharma"), form({ id: idOf("Arjun Verma") }));
    expect(() => react("Arjun Verma", slug, m.id)).toThrow(/closed/);
    for (let i = 0; i < 20; i++) react("Sana Ali", "general", open.id);
    expect(() => react("Sana Ali", "general", open.id)).toThrow(/very fast/);
  });
});

describe("alerts about new messages", () => {
  it("come once until they are read, in private chats and teams", () => {
    const slug = connect(); joinGroup("Dev Mishra"); joinGroup("Arjun Verma");
    say("Riya Sharma", slug, "1"); say("Riya Sharma", slug, "2"); say("Riya Sharma", GROUP, "3"); say("Dev Mishra", GROUP, "4");
    const mine = [{ text: "Riya Sharma sent you a message.", link: `/chat/${slug}`, read: 0 }, { text: "New messages in “[Sample] Two people for a hackathon”.", link: `/chat/${GROUP}`, read: 0 }];
    expect(chatAlerts("Arjun Verma")).toEqual(mine);
    expect(chatAlerts("Riya Sharma")).toEqual([mine[1]]);
    seenBy("Arjun Verma", slug);
    expect(chatAlerts("Arjun Verma")[0].read).toBe(1);
    say("Riya Sharma", slug, "5");
    expect(chatAlerts("Arjun Verma")).toEqual([mine[1], mine[0]]); // the old one made room
  });
  it("never come from open channels, or to someone who blocked the writer", () => {
    joinGroup("Dev Mishra");
    people.blockPerson(db, who("Dev Mishra"), form({ id: idOf("Riya Sharma") }));
    for (const slug of ["general", "sargam", "sargam-members", "year-2", "alumni", GROUP]) say("Riya Sharma", slug, "hi");
    expect(one(db, "select 1 from notifications where link like '/chat/%'")).toBeUndefined();
  });
});

it("the text of a reported message goes once the council has decided, if its writer deleted the account", () => {
  const m = say("Arjun Verma", "general", "something rude"), body = () => one<Message>(db, "select * from messages where id = ?", m.id)!.body;
  run(db, "insert into reports (message_id, reporter_id, reason) values (?, ?, 'Spam or scam')", m.id, who("Riya Sharma").user.id);
  people.deleteAccount(db, who("Arjun Verma"), form({ confirm: "DELETE" }));
  expect(body()).toBe("something rude");
  chat.decideReport(db, who("Mohit Saxena"), m.id, false);
  expect(body()).toBe("");
});
