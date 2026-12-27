import { all, type DB } from "./db";
import { longDate, nowIST } from "./format";
import { listings } from "./listings";
import { findPeople } from "./people";
import type { Viewer } from "./permissions";
import { officialCompanies } from "./placement-facts";
import { sharedPlacements } from "./placements";
import { findPlans } from "./plans";
import { contains, findPapers } from "./study";
import { openTeams } from "./teams";

type ClubHit = { slug: string; name: string; tagline: string; palette: string; texture: string };
type EventHit = { id: number; title: string; starts_at: string; venue: string };

/** One search for everything a person may see. Each part keeps its own rules about who sees what. */
export function searchAll(db: DB, v: Viewer | null, raw: string) {
  const q = raw.trim(), like = contains(q);
  if (q.length < 2) return null;
  const papers = findPapers(db, v, { q });
  return {
    clubs: all<ClubHit>(db, `select slug, name, tagline, palette, texture from clubs where status = 'active'
      and (name like ? escape '\\' or (tagline like ? escape '\\' and tagline not like '[%') or (about like ? escape '\\' and about not like '[%') or kind like ? escape '\\')
      order by name like ? escape '\\' desc, name limit 8`, like, like, like, like, like),
    people: findPeople(db, v, { q, limit: 8 }),
    plans: findPlans(db, v, q),
    listings: listings(db, v, { q, limit: 6 }),
    companies: officialCompanies(q),
    placements: sharedPlacements(db, v, { q, limit: 6 }),
    teams: openTeams(db, v, { q, limit: 6 }),
    events: all<EventHit>(db, `select e.id, e.title, e.starts_at, e.venue from events e left join clubs c on c.id = e.club_id
      where e.status = 'approved' and e.ends_at >= ? and (e.title like ? escape '\\' or e.about like ? escape '\\' or c.name like ? escape '\\') order by e.starts_at limit 6`, nowIST(), like, like, like)
      .map(e => ({ ...e, day: longDate(e.starts_at) })),
    papers: [...Map.groupBy(papers, p => p.subject)].slice(0, 6).map(([subject, list]) => ({ subject, n: list.length })),
  };
}
