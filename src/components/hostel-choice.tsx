import type { Hostel } from "@/lib/db";
import { Choice } from "./form";

const WHOM = { girls: "Girls' hostels", boys: "Boys' hostels", unknown: "Other" };
export const HostelChoice = ({ hostels, value }: { hostels: Pick<Hostel, "id" | "name" | "for_whom">[]; value?: number }) => (
  <Choice label="Which hostel do you live in?" name="id" required defaultValue={value ?? ""} hint="Its mess secretary checks and confirms you. Other people can't see where you live.">
    <option value="" disabled>Choose your hostel</option>
    {(["girls", "boys", "unknown"] as const).map(w => <optgroup key={w} label={WHOM[w]}>{hostels.filter(x => x.for_whom === w).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
  </Choice>
);
