import type { DatabaseSync } from "node:sqlite";
import { CLUB_FACTS, type ClubFact } from "../college/clubs";

export { CLUB_FACTS, type ClubFact };

const PLACEHOLDER = { tagline: "[Tagline to confirm]", about: "[About this club, to be written by its coordinators]", how: "Follow the club to hear when auditions open. Apply through the form on this page." };

/** Adds a club with its open chat and its members' chat. */
export function addClub(db: DatabaseSync, slug: string, f: ClubFact) {
  const { lastInsertRowid: id } = db.prepare("insert into clubs (slug, name, kind, palette, texture, tagline, about, how_to_join, instagram, website, source) values (?,?,?,?,?,?,?,?,?,?,?)")
    .run(slug, f.name, f.kind, f.palette, f.texture, f.tagline ?? PLACEHOLDER.tagline, f.about ?? PLACEHOLDER.about, f.how ?? PLACEHOLDER.how, f.instagram ?? "", f.website ?? "", f.source ?? "");
  const channel = db.prepare("insert into channels (slug, name, about, kind, club_id) values (?,?,?,?,?)");
  channel.run(slug, f.name, `Ask ${f.name} anything. Open to all students.`, "club_open", id);
  channel.run(`${slug}-members`, `${f.name} members`, `Only for ${f.name} members.`, "club_members", id);
}

/** Adds missing clubs with their two chats, and fills in what a club has not written itself. Never overwrites a club's own words. */
export function applyClubFacts(db: DatabaseSync) {
  for (const [slug, f] of Object.entries(CLUB_FACTS)) {
    const old = db.prepare("select * from clubs where slug = ?").get(slug) as Record<string, string | number> | undefined;
    if (!old) addClub(db, slug, f);
    else if (String(old.about).startsWith("[") && f.about) {
      db.prepare("update clubs set kind = ?, palette = ?, texture = ?, tagline = ?, about = ?, how_to_join = ?, instagram = ?, website = ?, source = ? where slug = ?")
        .run(f.kind, f.palette, f.texture, f.tagline ?? "", f.about, f.how ?? PLACEHOLDER.how, f.instagram || old.instagram, f.website || old.website, f.source ?? "", slug);
    }
  }
}

/**
 * Fills in what was found later: how earlier batches joined, and missing links. Only where our own waiting text or nothing stands there,
 * so a club's own words always stay.
 */
export function addLaterFacts(db: DatabaseSync) {
  for (const [slug, f] of Object.entries(CLUB_FACTS)) {
    if (f.how) db.prepare("update clubs set how_to_join = ?, source = ? where slug = ? and how_to_join = ? and source != ''").run(f.how, f.source ?? "", slug, PLACEHOLDER.how);
    db.prepare("update clubs set instagram = case when instagram = '' then ? else instagram end, website = case when website = '' then ? else website end where slug = ? and source != ''").run(f.instagram ?? "", f.website ?? "", slug);
  }
}
