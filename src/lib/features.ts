import type { ThingName } from "@/components/club";
import { hasClass } from "./class";
import { canSeeAuditLog, canSeePosts, isClassRep, isCouncil, isVerified, type Viewer } from "./permissions";

/*
 * Everything the app can do, once. The guide, its search and the "New" list come from here.
 * features.test.ts fails when a page has neither an entry nor a reason in NOT_LISTED.
 */

type V = Viewer | null;
/** `open` decides who is told about it. Leave it out when even a visitor may know. Never put a name or a number here. */
export type Feature = { title: string; line: string; href: string; thing: ThingName; group: Group; words?: string; since?: string; open?: (v: V) => boolean };
export const GROUPS = ["Every day", "Study and career", "Clubs and events", "People and plans", "Hostel and campus", "Your account", "Your work here"] as const;
type Group = (typeof GROUPS)[number];

const student = (v: V) => isVerified(v) && v.user.kind === "student", team = (v: V) => isVerified(v) && v.roles.some(r => r.role === "coordinator" || r.role === "core");

export const FEATURES: Feature[] = [
  { group: "Every day", title: "Your week", line: "Tests, events, journeys and meals of the next seven days", href: "/", thing: "calendar", words: "home today" },
  { group: "Every day", title: "My activity", line: "What you applied for, asked for or joined, and who acts next", href: "/me/activity", thing: "ticket", since: "2026-12-27", open: v => !!v, words: "applications requests status waiting" },
  { group: "Every day", title: "Alerts", line: "Choose which news you get, and when", href: "/notifications", thing: "bell", open: v => !!v, words: "notifications mute quiet archive digest" },
  { group: "Every day", title: "Search", line: "Clubs, people, papers, plans and companies in one box", href: "/search", thing: "papers" },
  { group: "Every day", title: "Chat", line: "Your class, year, branch, hostel, clubs and private talks", href: "/chat", thing: "chat", words: "message group" },

  { group: "Study and career", title: "Question papers", line: "CT1, CT2, Makeup CT and End semester papers of your course", href: "/study", thing: "papers", words: "exam previous year pdf upload ct" },
  { group: "Study and career", title: "Papers wanted", line: "Ask seniors for a paper that is missing", href: "/study/wanted", thing: "papers", words: "request missing" },
  { group: "Study and career", title: "Exam mode", line: "Home shows only tests, papers and your class", href: "/study#exam", thing: "class", open: hasClass, words: "focus ct quiet" },
  { group: "Study and career", title: "My class", line: "Test and assignment dates, notices and the class chat", href: "/class", thing: "class", open: v => !v || hasClass(v), words: "assignment deadline" },
  { group: "Study and career", title: "Placements", line: "Official figures, companies, and offers that seniors share", href: "/placements", thing: "cap", words: "package lpa job internship salary" },

  { group: "Clubs and events", title: "Clubs", line: "Find one that fits you, and follow it", href: "/clubs", thing: "flag", words: "society join" },
  { group: "Clubs and events", title: "Auditions", line: "Apply, choose your time and see every step", href: "/clubs", thing: "flag", words: "apply recruitment interview slot" },
  { group: "Clubs and events", title: "Events", line: "See what is on, and say that you are coming", href: "/events", thing: "calendar", words: "workshop calendar register" },
  { group: "Clubs and events", title: "Waiting list", line: "When an event is full, the next free place is offered to you", href: "/events", thing: "calendar", since: "2026-12-27", words: "queue full seat" },
  { group: "Clubs and events", title: "Passes", line: "A QR or short code that lets you in once", href: "/events", thing: "pass", words: "qr entry gate ticket" },
  { group: "Clubs and events", title: "Fests", line: "Cultural, sports and technical fests, with volunteers and passes", href: "/fests", thing: "fest", words: "volunteer cultural" },
  { group: "Clubs and events", title: "Sports", line: "Matches and live scores", href: "/sports", thing: "trophy", words: "cricket football score" },
  { group: "Clubs and events", title: "Club updates", line: "Photos and news from the clubs you follow", href: "/updates", thing: "flag", words: "posts" },

  { group: "People and plans", title: "Going home", line: "Find company for the same train, bus or day", href: "/journeys", thing: "train", words: "travel city ticket home" },
  { group: "People and plans", title: "Outings", line: "A film, a concert, food or a day out together", href: "/outings", thing: "ticket", words: "movie trip" },
  { group: "People and plans", title: "Team up", line: "Find people for a hackathon, project, study group or match", href: "/team-up", thing: "team", words: "players partner" },
  { group: "People and plans", title: "Pass it on", line: "Lost and found with an alert when something fits, and things to give, lend or sell", href: "/pass-on", thing: "pass", words: "books lost found borrow" },
  { group: "People and plans", title: "People", line: "Find students and alumni by year, branch or interest", href: "/people", thing: "people", words: "connect friend senior alumni" },
  { group: "People and plans", title: "Close circle", line: "Share moments only with the few people you choose", href: "/circle", thing: "circle", words: "friends private story" },
  { group: "People and plans", title: "Birthdays", line: "Wish friends on their day. Sharing yours is your choice", href: "/birthdays", thing: "cake" },

  { group: "Hostel and campus", title: "My hostel", line: "Mess menu, notices, chat and problem reports", href: "/hostel", thing: "house", words: "mess food room issue" },
  { group: "Hostel and campus", title: "Notices", line: "From the council, your class and your clubs", href: "/notices", thing: "bell" },
  { group: "Hostel and campus", title: "Help", line: "Emergency numbers, complaints and how to report something", href: "/help", thing: "chat", words: "ragging police report safety" },

  { group: "Your account", title: "My page", line: "Your pass, your profile and who sees what", href: "/me", thing: "pass", open: v => !!v, words: "privacy password dark profile delete download" },
  { group: "Your account", title: "Where you are signed in", line: "See your devices and sign out of any of them", href: "/me#devices", thing: "pass", since: "2026-12-27", open: v => !!v, words: "session phone logout security" },
  { group: "Your account", title: "First-day guide", line: "Interests, city, clubs, hostel and class in five short steps", href: "/start", thing: "cap", open: v => !!v, words: "setup begin" },

  { group: "Your work here", title: "Club desk", line: "Page, team, auditions, events and the handover book", href: "/clubs", thing: "flag", open: team, words: "coordinator manage" },
  { group: "Your work here", title: "Post an event", line: "The app warns you when a hall is already taken", href: "/events/new", thing: "calendar", open: v => team(v) || isCouncil(v), words: "venue hall" },
  { group: "Your work here", title: "Class dates", line: "Keep the test and assignment dates of your class", href: "/class", thing: "class", open: v => student(v) && isClassRep(v, v!.user.branch, v!.user.year), words: "representative" },
  { group: "Your work here", title: "Hostel desk", line: "Confirm residents, write the menu and answer problems", href: "/hostel/desk", thing: "house", open: v => isVerified(v) && v.roles.some(r => r.role === "mess_secretary" || r.role === "mess_member"), words: "mess secretary" },
  { group: "Your work here", title: "Council", line: "Everything that waits for your answer", href: "/council", thing: "stamp", open: isCouncil, words: "approve queue" },
  { group: "Your work here", title: "Posts and people", line: "Who holds which post, and until when", href: "/council/roles", thing: "people", open: canSeePosts, words: "role appoint" },
  { group: "Your work here", title: "Halls", line: "Every hall with all its names, so clashes are found", href: "/council/halls", thing: "stamp", since: "2026-12-27", open: isCouncil, words: "venue room building" },
  { group: "Your work here", title: "Activity log", line: "Every decision and change of post", href: "/council/record", thing: "stamp", open: canSeeAuditLog, words: "audit record" },
];

/** Pages without their own entry, and why. A page inside a listed place, such as /events/7, needs no line here. */
export const NOT_LISTED: Record<string, string> = {
  "/campus": "A menu of places that are all listed", "/together": "A menu of places that are all listed", "/explore": "The guide itself", "/try": "Linked from the guide for visitors",
  "/register": "Before signing in", "/signin": "Before signing in", "/verify": "Part of signing up", "/two-step": "Shown to council members when they need it", "/reset": "Opens only from a one-time link",
  "/terms": "Linked from sign-up and from My page", "/pass": "Opens from a scanned pass",
};

/** What this person can use. Someone who may not know about a tool never gets its name, also not through the search. */
export function featuresFor(v: V, q = ""): Feature[] {
  const all = FEATURES.filter(f => !f.open || f.open(v)), typed = q.toLowerCase().split(/\s+/).filter(Boolean);
  return typed.length ? all.filter(f => typed.every(w => `${f.title} ${f.line} ${f.words ?? ""} ${f.group}`.toLowerCase().includes(w))) : all;
}
/** Added in the last six weeks. */
export const newFeatures = (v: V, today: string) => featuresFor(v).filter(f => f.since && f.since <= today && Date.parse(today) - Date.parse(f.since) < 42 * 86400000);
