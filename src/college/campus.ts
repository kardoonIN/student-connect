// SAMPLE DATA. Hostels, offices, fests and games of your college.
type Wing = "cultural" | "sports" | "technical";

/** `committee` is for a hostel where a mess committee works with the mess manager. */
export const HOSTELS: { id: string; name: string; for: "boys" | "girls" | "unknown"; facilities?: string; about?: string; committee?: boolean }[] = [
  { id: "kaveri", name: "Kaveri Hostel", for: "girls", facilities: "Common room, Wi-Fi and a mess" },
  { id: "narmada", name: "Narmada Hostel", for: "girls", facilities: "Wi-Fi, a library and a mess" },
  { id: "ganga", name: "Ganga Hostel", for: "boys", facilities: "Table tennis, a water cooler and a mess", committee: true },
  { id: "yamuna", name: "Yamuna Hostel", for: "boys", facilities: "Badminton and a mess", about: "First-year boys live here." },
];

/** Cells and offices. They get a page like a club. `source` is where the text comes from. */
export const BODIES: { slug: string; name: string; kind: string; wing: Wing | "service"; palette: string; texture: string; tagline: string; about: string; instagram?: string; website?: string; source: string }[] = [
  { slug: "e-cell", name: "E-Cell", palette: "lemon", texture: "rays", kind: "Cell", wing: "technical", tagline: "The entrepreneurship cell",
    about: "E-Cell is for students who are curious about startups and business.", source: "https://college.example/e-cell" },
  { slug: "placement-cell", name: "Training and Placement Cell", palette: "neel", texture: "bridge", kind: "Cell", wing: "service", tagline: "Campus placements and training",
    about: "This office works with recruiters and helps students prepare for placements.", website: "https://college.example/placements", source: "https://college.example/placements" },
];

/** Fests have no dates here. The council announces them in the app. */
export const FESTS: { slug: string; name: string; palette: string; texture: string; tagline: string; about: string; wing: Wing; month?: string; website?: string; instagram?: string; source: string; events?: string[] }[] = [
  { slug: "utsav", name: "Utsav", palette: "jamun", texture: "bursts", tagline: "The yearly cultural fest", wing: "cultural", month: "February",
    about: "Utsav is the cultural and literary fest. Students from other colleges take part too.", source: "https://college.example/utsav",
    events: ["Group singing", "Instrumental music", "Dance", "Street theatre", "Sketching", "Rangoli", "Quizzes"] },
  { slug: "khel-week", name: "Khel Week", palette: "brick", texture: "lanes", tagline: "The yearly sports fest", wing: "sports", month: "February",
    about: "Hostels play against each other, and other colleges come to play as well.", source: "https://college.example/khel-week",
    events: ["Athletics", "Badminton", "Basketball", "Cricket", "Football", "Kabaddi", "Table tennis", "Volleyball", "Chess", "Carrom"] },
  { slug: "tech-week", name: "Tech Week", palette: "neel", texture: "circuit", tagline: "The yearly technical fest", wing: "technical", month: "November",
    about: "Contests, talks and workshops from every department.", source: "https://college.example/tech-week",
    events: ["Coding contests", "Robot racing", "Paper presentations", "Workshops"] },
];

export const SPORTS: string[] = ["Athletics", "Badminton", "Basketball", "Carrom", "Chess", "Cricket", "E-sports", "Football", "Kabaddi", "Table tennis", "Taekwondo", "Volleyball"];
