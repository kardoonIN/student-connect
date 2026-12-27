// SAMPLE DATA. Courses of your college. Every id also needs a list in subjects.ts.
export type Programme = { id: string; name: string; short: string; level: "UG" | "PG"; years: number; group: string };
export const PROGRAMMES: Programme[] = [
  { id: "btech-cse", name: "Computer Science and Engineering", short: "CSE", level: "UG", years: 4, group: "BTech" },
  { id: "btech-cse-ai", name: "Computer Science and Engineering (Artificial Intelligence)", short: "CSE-AI", level: "UG", years: 4, group: "BTech" },
  { id: "btech-ece", name: "Electronics and Communication Engineering", short: "ECE", level: "UG", years: 4, group: "BTech" },
  { id: "btech-ee", name: "Electrical Engineering", short: "EE", level: "UG", years: 4, group: "BTech" },
  { id: "btech-me", name: "Mechanical Engineering", short: "ME", level: "UG", years: 4, group: "BTech" },
  { id: "btech-ce", name: "Civil Engineering", short: "CE", level: "UG", years: 4, group: "BTech" },
  { id: "btech-che", name: "Chemical Engineering", short: "CHE", level: "UG", years: 4, group: "BTech" },
  { id: "mca", name: "Master of Computer Applications", short: "MCA", level: "PG", years: 2, group: "MCA" },
  { id: "mba", name: "Master of Business Administration", short: "MBA", level: "PG", years: 2, group: "MBA" },
  { id: "mtech-structural", name: "Structural Engineering", short: "MTech Structural", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-ai-ds", name: "Artificial Intelligence and Data Science", short: "MTech AI & DS", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-biotech", name: "Biotechnology", short: "MTech Biotech", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-environmental", name: "Environmental Engineering", short: "MTech Environmental", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-mechanical", name: "Mechanical Engineering", short: "MTech ME", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-microelectronics", name: "Microelectronics Engineering", short: "MTech Microelectronics", level: "PG", years: 2, group: "MTech" },
  { id: "mtech-power-energy", name: "Power and Energy System", short: "MTech Power & Energy", level: "PG", years: 2, group: "MTech" },
];
