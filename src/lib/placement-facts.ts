import { COMPANIES } from "../college/placements";

export * from "../college/placements";
export type CompanySet = keyof typeof COMPANIES;

/** Companies in the official figures whose name has these letters, newest figure first. */
export function officialCompanies(q: string): { company: string; line: string; set: CompanySet }[] {
  const s = q.trim().toLowerCase(), found = new Map<string, { company: string; line: string; set: CompanySet }>();
  if (s.length < 2) return [];
  for (const [set, { name, rows }] of Object.entries(COMPANIES) as [CompanySet, typeof COMPANIES[CompanySet]][])
    for (const [company, , pay] of rows) if (company.toLowerCase().includes(s) && !found.has(company)) found.set(company, { company, set, line: `${name}: ${set === "interns" ? "" : "up to "}${pay}` });
  return [...found.values()].slice(0, 6);
}
