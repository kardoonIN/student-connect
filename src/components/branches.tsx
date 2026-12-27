import { ALUMNI_BRANCHES, BRANCHES, PROGRAMMES } from "@/lib/options";

/** The courses of the college for a select, with their full names. `year` leaves out courses that are shorter than that. */
export function BranchOptions({ year = 1, alumni }: { year?: number; alumni?: boolean }) {
  const groups = Map.groupBy(PROGRAMMES.filter(p => p.years >= year), p => (p.level === "UG" ? "BTech, 4 years" : "MCA, MBA and MTech, 2 years"));
  return <>
    {[...groups].map(([label, list]) => (
      <optgroup key={label} label={label}>{list.map(p => <option key={p.id} value={p.short}>{p.short}: {p.name}</option>)}</optgroup>
    ))}
    {alumni && <optgroup label="Earlier courses">{ALUMNI_BRANCHES.slice(BRANCHES.length).map(b => <option key={b}>{b}</option>)}</optgroup>}
  </>;
}
