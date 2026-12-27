// SAMPLE DATA. Every figure, company name and link here is made up. Use only figures your placement cell has published.
const CELL = "https://college.example/placements";
export const BROCHURE = `${CELL}/brochure.pdf`;
export const SOURCES = [{ name: "Placement brochure", note: "Sample link", href: BROCHURE }];
export const POLICY = `${CELL}/policy.pdf`;
export const CELL_SITE = CELL;
/** Shown under the sources. Say when you read them, and where they disagree. */
export const SOURCES_NOTE = "These are sample figures, not real ones.";

/** The newest session. Packages are in lakh rupees a year. */
export const LATEST = { session: "2024-25", placed: 100, highest: 20, average: 6, companies: "25", abroad: 0 };
export const SESSIONS: { session: string; offers: number; highest?: number; average?: number }[] = [
  { session: "2024-25", offers: 100, highest: 20, average: 6 }, { session: "2023-24", offers: 90, highest: 18, average: 5 }, { session: "2022-23", offers: 80 },
];
/** Students placed in the newest session. */
export const BY_BRANCH: [name: string, placed: number][] = [["CSE", 40], ["ECE", 25], ["ME", 20], ["MBA", 15]];
/** BTech only, as reported to the government ranking, NIRF. Median in lakh a year. */
export const BTECH: { session: string; graduated: number; placed: number; median: number }[] = [
  { session: "2023-24", graduated: 150, placed: 90, median: 5 }, { session: "2022-23", graduated: 140, placed: 80, median: 4.5 },
];

type Row = [company: string, students: number, pay: string];
/** Company by company, highest package first. Keep the key "interns" for internships. */
export const COMPANIES: Record<"latest" | "interns", { name: string; pay: string; rows: Row[] }> = {
  latest: { name: "2024-25", pay: "Highest package", rows: [["Sample Software", 3, "20 LPA"], ["Sample Motors", 5, "8 LPA"], ["Sample Bank", 4, "6 LPA"]] },
  interns: { name: "Internships", pay: "Stipend", rows: [["Sample Software", 2, "₹40,000 a month"]] },
};
export const RECRUITERS = ["Sample Software", "Sample Motors", "Sample Bank", "Sample Power"];

/** The placement policy in short. */
export const RULES: [string, string][] = [
  ["Who can take part", "You register with the placement cell, and it confirms you. Each company also sets its own conditions."],
  ["If you register, go", "Missing a test or an interview you registered for can block you from later drives."],
  ["What to carry", "Your ID card, every time."],
  ["Which news to trust", "Only what the placement cell sends to your college mail or puts on its own site."],
];
