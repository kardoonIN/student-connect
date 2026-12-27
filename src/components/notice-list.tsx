import type { Result } from "@/lib/act";
import type { NoticeRow } from "@/lib/home";
import { postedOn, utcToIST } from "@/lib/format";
import { audienceName, noticeFrom } from "@/lib/notices";
import { ActionForm, Submit } from "./form";

export function NoticeList({ notices, takeDown, removable = [] }: { notices: NoticeRow[]; takeDown?: (prev: Result, form: FormData) => Promise<Result>; removable?: number[] }) {
  return (
    <ul className="rows">
      {notices.map(n => (
        <li key={n.id}>
          <details className="group/notice">
            <summary className="flex min-h-11 list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
              <span className="flex-1">
                {!!n.urgent && <span className="tag tag-hot mb-1.5">Urgent</span>}
                <span className="block font-semibold">{n.title}</span>
                <span className="hint block">{noticeFrom(n)}, {postedOn(utcToIST(n.created_at))}</span>
              </span>
              <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-soft transition-[rotate] duration-300 group-open/notice:rotate-180"><path d="m5 8 5 5 5-5" /></svg>
            </summary>
            <p className="mt-2 max-w-prose whitespace-pre-line">{n.body}</p>
            <p className="hint mt-2">Sent to: {audienceName(n.audience)}</p>
            {takeDown && removable.includes(n.id) && (
              <ActionForm action={takeDown} className="mt-3"><input type="hidden" name="id" value={n.id} /><Submit className="btn-danger btn-small" confirm="Take down this notice? It cannot be brought back.">Take down</Submit></ActionForm>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}
