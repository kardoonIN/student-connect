import { ActionForm, Submit } from "@/components/form";
import { Icon } from "@/components/icons";
import { fileSize } from "@/lib/format";
import { paperName, type PaperRow } from "@/lib/study";
import { savePaper } from "./actions";

/** One paper in a list: save it, or open its file. `place` adds the course and semester. */
export function PaperSheet({ p, member, place }: { p: PaperRow; member: boolean; place: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <h4 className="font-semibold">{p.exam_type}, {p.year}</h4>
        <p className="hint">{place && `Semester ${p.semester}, ${p.branch}. `}{p.file_name ? fileSize(p.size_bytes) : "Sample, no file"}</p>
      </div>
      {member && <>
        <ActionForm quiet action={savePaper}>
          <input type="hidden" name="id" value={p.id} />
          <Submit name="save" value={p.saved ? "0" : "1"} aria-pressed={!!p.saved} className="size-11 min-h-0 bg-transparent p-0 text-ink hover:bg-ink/7">
            <Icon name="save" filled={!!p.saved} /><span className="sr-only">{p.saved ? "Remove from saved: " : "Save "}{paperName(p)}</span>
          </Submit>
        </ActionForm>
        {p.file_name && <a href={`/api/papers/${p.id}`} target="_blank" className="btn btn-line btn-small">Open<span className="sr-only"> {paperName(p)} in a new tab</span></a>}
      </>}
    </li>
  );
}
