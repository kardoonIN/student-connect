import { all, type DB } from "./db";
import { sessionStartUTC } from "./format";
import { noticeById, type NoticeRow } from "./home";
import { hasClass } from "./class";
import { canSeeNotice, isVerified, type Viewer } from "./permissions";
import { postById, type PostRow } from "./posts";

/** Everything a club, my class or my hostel has written. Class and hostel come from the person, never from the page address. */
export type Source = { club: number } | "class" | "hostel";
export type TimelineItem = { at: string; post: PostRow; notice?: undefined } | { at: string; notice: NoticeRow; post?: undefined };

/** Newest first, `limit` at a time. `next` is what to pass as `before` for the older ones. */
export function timeline(db: DB, v: Viewer | null, from: Source, { limit = 20, before, only = "" }: { limit?: number; before?: string; only?: "notice" | "" } = {}): { items: TimelineItem[]; next: string | null } {
  let sql: string, a: string | number, b: string | number = 0;
  if (typeof from === "object") {
    a = from.club; b = isVerified(v) ? v.user.id : 0;
    const member = v?.roles.some(r => r.club_id === from.club) ? 1 : 0;
    sql = `select 'post' kind, id, created_at at from posts where club_id = ?1 and hidden = 0 union all select 'notice', id, created_at from notices where club_id = ?1 and (audience = 'everyone' or ${member} or created_by = ?2)`;
  } else {
    if (from === "class" ? !hasClass(v) : !isVerified(v) || !v.hostel) return { items: [], next: null };
    a = from === "class" ? `class:${v!.user.branch}:${v!.user.year}` : `hostel:${v!.hostel}`;
    if (from === "class") b = sessionStartUTC();
    sql = "select 'notice' kind, id, created_at at from notices where club_id is null and audience = ?1 and created_at >= ?2";
  }
  const [at, kind, id] = /^([\d :-]{19})~(post|notice)~(\d{1,9})$/.exec(before ?? "")?.slice(1) ?? ["9999", "z", "0"];
  const rows = all<{ kind: "post" | "notice"; id: number; at: string }>(db, `select * from (${sql}) where (at, kind, id) < (?3, ?4, ?5) and (?7 = '' or kind = ?7) order by at desc, kind desc, id desc limit ?6`, a, b, at, kind, Number(id), limit + 1, only);
  const shown = rows.slice(0, limit), last = shown.at(-1);
  return {
    items: shown.flatMap((r): TimelineItem[] => {
      if (r.kind === "post") { const post = postById(db, v, r.id); return post ? [{ at: r.at, post }] : []; }
      const notice = noticeById(db, r.id);
      return notice && canSeeNotice(v, notice) ? [{ at: r.at, notice }] : [];
    }),
    next: rows.length > limit && last ? `${last.at}~${last.kind}~${last.id}` : null,
  };
}
