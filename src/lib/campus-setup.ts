import type { DatabaseSync } from "node:sqlite";
import { BODIES, FESTS, HOSTELS } from "../college/campus";
import { addClub, addLaterFacts, applyClubFacts, CLUB_FACTS } from "./club-facts";
import { yearName } from "./format";
import { PROGRAMMES } from "./options";

/** Where a body's text comes from, in words. */
const site = (url: string) => { const host = new URL(url).hostname.replace(/^www\./, ""); return host === "instagram.com" ? "its Instagram page" : host; };

/**
 * Adds the hostels, fests, college bodies and the chats of every branch, class and hostel that are not there yet.
 * Used by the seed and by one database upgrade. Never changes what a person has written.
 */
export function setUpCampus(db: DatabaseSync) {
  const has = (table: "clubs" | "channels", slug: string) => !!db.prepare(`select 1 from ${table} where slug = ?`).get(slug);

  applyClubFacts(db); // Brings in what was found later about clubs that still show a placeholder.
  const wing = db.prepare("update clubs set wing = ? where slug = ? and proposed_by is null");
  for (const [slug, { kind, wing: own }] of Object.entries(CLUB_FACTS))
    wing.run(own ?? (kind === "Sports" ? "sports" : ["Technical", "Society"].includes(kind) ? "technical" : "cultural"), slug);

  for (const b of BODIES) if (!has("clubs", b.slug) && !has("channels", b.slug)) {
    addClub(db, b.slug, { ...b, source: site(b.source), how: b.wing === "service" ? "There are no auditions here. Use the links on this page to reach it." : undefined });
    wing.run(b.wing, b.slug);
  }

  const hostel = db.prepare("insert or ignore into hostels (slug, name, for_whom, about) values (?, ?, ?, ?)");
  for (const h of HOSTELS) hostel.run(h.id, h.name, h.for, h.about ?? "");
  addLaterCampus(db);

  // BTech IT is no longer offered. Only made-up sample students are moved; a real person's branch is for the council to correct.
  db.exec("update users set branch = 'CSE' where branch = 'IT' and kind = 'student' and email like '%@sample.test'");
  const channel = db.prepare("insert or ignore into channels (slug, name, about, kind, branch, year, hostel_id) values (?,?,?,?,?,?,?)");
  for (const { id, short, years } of PROGRAMMES) {
    const slug = id.replace(/^btech-/, "");
    channel.run(`branch-${slug}`, short, `Everyone who studies ${short} now, all years.`, "branch", short, null, null);
    for (let y = 1; y <= years; y++) channel.run(`class-${slug}-${y}`, `${short}, ${yearName(y).toLowerCase()}`, "Only for this class.", "class", short, y, null);
  }
  for (const h of db.prepare("select id, slug, name from hostels").all() as { id: number; slug: string; name: string }[])
    channel.run(`hostel-${h.slug}`, h.name, "Only for people the hostel's mess secretary has confirmed.", "hostel", null, null, h.id);
}

/** Fests that are not there yet, and what was found later about clubs. */
export function addLaterCampus(db: DatabaseSync) {
  // No dates: a fest gets its dates only when the council announces them.
  const fest = db.prepare("insert or ignore into fests (slug, name, tagline, about, wing, palette, texture, website, instagram, month, source) values (?,?,?,?,?,?,?,?,?,?,?)");
  for (const f of FESTS) fest.run(f.slug, f.name, f.tagline, f.about, f.wing, f.palette, f.texture, f.website ?? "", f.instagram ?? "", f.month ?? "", f.source);
  addLaterFacts(db);
}
