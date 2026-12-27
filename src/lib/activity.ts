import { all, type DB } from "./db";
import { longDate, nowIST, plural, shortDate, todayIST } from "./format";
import { myListings } from "./listings";
import { lostMatches } from "./lost-match";
import { STAGES } from "./options";
import type { Viewer } from "./permissions";
import { until } from "./waitlist";
import type { ThingName } from "@/components/club";

/** `turn` says who acts next: me, someone else, or nobody because it is settled. */
export type Act = { key: string; title: string; now: string; href: string; thing: ThingName; turn: "me" | "them" | "done" };

/** Everything this person has started and not finished, each with who acts next. Every query is about the person's own rows only. */
export function myActivity(db: DB, v: Viewer): Act[] {
  const me = v.user.id, today = todayIST(), now = nowIST(), out: Act[] = [];
  const add = (thing: ThingName, turn: Act["turn"], key: string, title: string, text: string, href: string) => out.push({ key, title, now: text, href, thing, turn });

  for (const a of all<{ id: number; audition: number; club: string; slug: string; stage: keyof typeof STAGES; slot: string; slot_id: number | null; results_on: string }>(db,
    `select ap.id, a.id audition, c.name club, c.slug, ap.stage, ap.slot, ap.slot_id, a.results_on from applications ap join auditions a on a.id = ap.audition_id join clubs c on c.id = a.club_id
     where ap.user_id = ? and ap.stage != 'withdrawn' order by ap.updated_at desc`, me)) {
    const link = `/clubs/${a.slug}/apply?a=${a.audition}`, title = `Audition for ${a.club}`;
    if (a.stage === "shortlisted") add("flag", "me", `a${a.id}`, title, "Choose your time.", link);
    else if (a.stage === "audition") add("flag", a.slot >= today || a.slot_id ? "me" : "them", `a${a.id}`, title, a.slot ? `Be there: ${a.slot}` : `${a.club} adds the time next.`, link);
    else if (a.stage === "applied") add("flag", "them", `a${a.id}`, title, `${a.club} reads your answers.${a.results_on >= today ? ` Results on ${longDate(a.results_on)}.` : ""}`, link);
    else add("flag", a.stage === "waitlisted" ? "them" : "done", `a${a.id}`, title, `${STAGES[a.stage]}.`, link);
  }
  for (const w of all<{ id: number; title: string; offered_until: string | null; ahead: number }>(db, `select e.id, e.title, w.offered_until, (select count(*) from event_waits x where x.event_id = w.event_id and x.offered_until is null and x.id < w.id) ahead
      from event_waits w join events e on e.id = w.event_id where w.user_id = ? and e.starts_at > ? and (w.offered_until is null or w.offered_until > ?)`, me, now, now))
    add("calendar", w.offered_until ? "me" : "them", `w${w.id}`, w.title, w.offered_until ? `A place is yours until ${until(w.offered_until)}.` : `Waiting list. ${w.ahead ? `${plural(w.ahead, "person is", "people are")} before you.` : "You are next."}`, `/events/${w.id}`);
  for (const e of all<{ id: number; title: string; starts_at: string }>(db, "select e.id, e.title, e.starts_at from rsvps r join events e on e.id = r.event_id where r.user_id = ? and e.status = 'approved' and e.ends_at >= ? order by e.starts_at", me, now))
    add("calendar", "done", `e${e.id}`, e.title, `You are going on ${shortDate(e.starts_at)}. Your pass is ready.`, `/events/${e.id}`);
  for (const e of all<{ id: number; title: string; status: string }>(db, "select id, title, case when status = 'approved' then 'change' else status end status from events where created_by = ?1 and starts_at > ?2 and (status in ('pending','rejected') or (status = 'approved' and changes != ''))", me, now))
    add("calendar", e.status === "rejected" ? "me" : "them", `m${e.id}`, e.title, e.status === "rejected" ? "The council sent it back. Read why, and send it again." : `The council checks ${e.status === "change" ? "your change" : "it"} next.`, `/events/${e.id}`);

  for (const p of all<{ id: number; kind: string; title: string; on_date: string }>(db, "select p.id, p.kind, p.title, p.on_date from plan_members m join plans p on p.id = m.plan_id where m.user_id = ? and m.status = 'asked' and p.status != 'removed' and p.on_date >= ?", me, today))
    add(p.kind === "journey" ? "train" : "ticket", "them", `p${p.id}`, p.title, `You asked to join on ${shortDate(p.on_date)}. The person who shared it answers.`, `/${p.kind === "journey" ? "journeys" : "outings"}/${p.id}`);
  for (const t of all<{ id: number; title: string }>(db, "select t.id, t.title from team_members m join teams t on t.id = m.team_id where m.user_id = ? and m.status = 'asked' and t.status = 'open'", me))
    add("team", "them", `t${t.id}`, t.title, "You asked to join. The person who started the team answers.", `/team-up/${t.id}`);
  for (const h of all<{ name: string }>(db, "select h.name from hostel_members m join hostels h on h.id = m.hostel_id where m.user_id = ? and m.status = 'asked'", me))
    add("house", "them", "hostel", h.name, "The mess secretary confirms that you live there.", "/hostel");
  for (const f of all<{ name: string; slug: string }>(db, "select f.name, f.slug from fest_helpers h join fests f on f.id = h.fest_id where h.user_id = ? and h.status = 'asked'", me))
    add("fest", "them", `f${f.slug}`, `Volunteer for ${f.name}`, "The fest's team answers.", `/fests/${f.slug}`);
  for (const p of all<{ id: number; subject: string; exam_type: string; year: number; status: string; review_note: string }>(db, "select id, subject, exam_type, year, status, review_note from papers where uploaded_by = ? and status != 'approved' order by id desc limit 10", me))
    add("papers", p.status === "pending" ? "them" : "me", `u${p.id}`, `${p.subject}, ${p.exam_type} ${p.year}`, p.status === "pending" ? "The council checks your paper next." : `Not approved.${p.review_note ? ` ${p.review_note}` : ""}`, "/study/upload");
  for (const w of all<{ subject: string; exam_type: string }>(db, "select subject, exam_type from paper_wants where user_id = ?", me))
    add("papers", "them", `q${w.subject}${w.exam_type}`, `${w.subject}${w.exam_type && `, ${w.exam_type}`}`, "You asked for this paper. You get an alert when someone adds it.", "/study/wanted");
  for (const i of all<{ id: number; kind: string; place: string; status: string }>(db, "select id, kind, place, status from hostel_issues where user_id = ? and status != 'done'", me))
    add("house", "them", `i${i.id}`, `${i.kind}, ${i.place}`, i.status === "working" ? "Your mess secretary is working on it." : "Your mess secretary reads it next.", "/hostel/issues");
  for (const l of myListings(db, v)) if (l.kind === "lost" || l.kind === "found") {
    const n = lostMatches(db, v, l).length;
    add("pass", n ? "me" : "them", `l${l.id}`, l.title, n ? `${plural(n, "post", "posts")} may be the same thing. Have a look.` : l.kind === "lost" ? "You get an alert when someone posts something like it." : "The owner gets an alert when they post it as lost.", `/pass-on/${l.id}`);
  }
  if (all(db, "select 1 from detail_changes where user_id = ? and status = 'open'", me).length) add("pass", "them", "detail", "Correction of your account", "The council checks it next.", "/me");
  if (v.user.women === "asked") add("pass", "them", "women", "Women-only plans", "The council checks it next.", "/me#privacy");
  for (const c of all<{ id: number; name: string; status: string }>(db, "select id, name, status from clubs where proposed_by = ? and status = 'pending'", me)) add("flag", "them", `c${c.id}`, c.name, "The council decides about your new club.", "/clubs");
  return out;
}
