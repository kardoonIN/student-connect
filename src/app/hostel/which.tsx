import { Choice, SendOnChange } from "@/components/form";
import type { Hostel } from "@/lib/db";

/** Which hostel this desk is for. Only someone with more than one sees it. */
export function Which({ hostels, now }: { hostels: Pick<Hostel, "slug" | "name">[]; now: string }) {
  return hostels.length < 2 ? null : (
    <form className="mb-8"><SendOnChange><Choice label="Hostel" name="h" defaultValue={now}>{hostels.map(h => <option key={h.slug} value={h.slug}>{h.name}</option>)}</Choice></SendOnChange></form>
  );
}
