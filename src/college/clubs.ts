// SAMPLE DATA. Clubs of your college. `palette` and `texture` are names from src/lib/posters.ts.
// `source` says where a description comes from. The app shows it until the club writes its own page.
export type ClubFact = { name: string; kind: string; wing?: "cultural" | "sports" | "technical" | "service"; palette: string; texture: string; tagline?: string; about?: string; how?: string; instagram?: string; website?: string; source?: string };

const source = "made-up sample data";
export const CLUB_FACTS: Record<string, ClubFact> = {
  sargam: { name: "Sargam", kind: "Cultural", palette: "gulal", texture: "strings", tagline: "The music club", source,
    about: "Sargam is for people who sing or play an instrument, trained or not.", how: "Auditions have two rounds: a song you choose, then a song chosen on the spot." },
  robotics: { name: "Robotics", kind: "Technical", palette: "neel", texture: "circuit", tagline: "Drones, line followers and robots", source,
    about: "Members learn electronics, mechanics and programming by building things together.", how: "Come to the open lab sessions first. A short talk about what you want to build follows." },
  rangmanch: { name: "Rangmanch", kind: "Cultural", palette: "marigold", texture: "masks", tagline: "The drama club", source,
    about: "Rangmanch puts on stage plays and street theatre.", how: "Read a short scene and act it out." },
  shutter: { name: "Shutter", kind: "Cultural", palette: "peacock", texture: "lens", tagline: "The photography and film club", source,
    about: "Shutter photographs and films campus events, and holds workshops for beginners.", how: "Send your best photo on a theme, then come for a talk." },
  canvas: { name: "Canvas", kind: "Cultural", palette: "rose", texture: "brush", tagline: "The fine arts club", source,
    about: "Canvas paints walls, posters and stage sets.", how: "You do not have to be good at art already." },
  quill: { name: "Quill", kind: "Cultural", wing: "technical", palette: "marigold", texture: "book", tagline: "The literary club", source,
    about: "Quill is for writing, debating, quizzing and public speaking, in English and Hindi.", how: "Give a short speech or bring something you wrote." },
  "code-circle": { name: "Code Circle", kind: "Technical", palette: "mint", texture: "triangles", tagline: "The coding club", source,
    about: "Code Circle runs programming classes for first years and regular contests.", how: "Join by coming to the classes and taking part in contests." },
  aero: { name: "Aero Club", kind: "Technical", palette: "lemon", texture: "checks", tagline: "The model aviation club", source,
    about: "Members design, build and fly model aircraft." },
  sahyog: { name: "Sahyog", kind: "Social service", palette: "mehndi", texture: "petals", tagline: "The volunteering club", source,
    about: "Volunteers teach children near the campus and run donation drives.", how: "Come to a teaching session." },
  "sports-club": { name: "Sports Club", kind: "Sports", palette: "mint", texture: "lanes", tagline: "Teams and tournaments", source,
    about: "The Sports Club looks after the college teams and the matches between hostels." },
  "electrical-society": { name: "Electrical Society", kind: "Society", palette: "lemon", texture: "bolt", tagline: "The society of the Electrical Engineering Department", source,
    about: "The society holds workshops, talks and industrial visits." },
};
