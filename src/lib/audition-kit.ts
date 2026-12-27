// What an audition is made of. Safe to use in the browser: no database code here.
export const QUESTION_TYPES = {
  long: "Long answer", short: "Short answer", one: "Choose one", many: "Choose any", link: "Link", photo: "Photo", yes: "Yes or no",
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;
/** `roles` is empty when everyone gets the question. */
export type Question = { id: string; type: QuestionType; label: string; help: string; options: string[]; need: boolean; roles: string[] };
export type Round = { name: string; about: string };
export type Answers = Record<string, string | string[]>;

export const LIMITS = { roles: 12, questions: 12, rounds: 4, criteria: 6, options: 10, answer: 2000 } as const;
/** Questions this person gets for the roles they chose. */
export const askedOf = (form: Question[], role: string, role2 = "") => form.filter(q => !q.roles.length || q.roles.includes(role) || (!!role2 && q.roles.includes(role2)));
export const SCORES = ["Not yet", "Fair", "Good", "Very good", "Excellent"] as const;

type Ask = Partial<Omit<Question, "id" | "label">> & { label: string };
const ask = (label: string, o: Omit<Ask, "label"> = {}): Ask => ({ label, ...o });
const FREE = ask("When are you free after classes?", { type: "many", options: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Weekend"] });
const WHY = ask("Why do you want to join us?", { type: "long", help: "Two or three honest lines are enough." });
const LEVEL = ask("How much experience do you have?", { type: "one", options: ["None yet, I want to learn", "Some, on my own", "I have performed or competed"] });

/** Questions a club can add with one tap. */
export const QUESTION_BANK: Ask[] = [
  WHY, FREE, LEVEL,
  ask("Link to something you made", { type: "link", need: false, help: "A public link: Drive, YouTube, Instagram, GitHub or Behance." }),
  ask("Can you stay for practice after 5 pm?", { type: "yes" }),
  ask("Which other clubs are you applying to?", { type: "short", need: false, help: "This only helps us avoid clashing times." }),
  ask("Do you need anything from us to take part comfortably?", { type: "short", need: false, help: "For example a ground-floor room, a sign interpreter or more time." }),
];

export type Template = { id: string; name: string; title: string; about: string; prepare: string; roles: string[]; form: Ask[]; rounds: Round[]; criteria: string[] };
/** Starting points for each kind of club. The team changes whatever does not fit. */
export const TEMPLATES: Template[] = [
  {
    id: "music", name: "Music", title: "Auditions for the music team", about: "Sing or play for us. We look for people who enjoy making music with others.",
    prepare: "Prepare one song of your choice, up to 2 minutes. Bring your own instrument if you can. The panel may then ask for a second song.",
    roles: ["Vocals", "Guitar", "Keyboard", "Drums and percussion", "Other instrument"],
    form: [LEVEL, ask("What do you sing or play, and what kind of music do you like?", { type: "long" }), ask("Link to a recording", { type: "link", need: false, help: "A phone recording is fine. Make sure anyone with the link can open it." }), FREE],
    rounds: [{ name: "Your song", about: "Sing or play the piece you prepared." }, { name: "Panel's song", about: "Try a song the panel gives you, and jam with members." }],
    criteria: ["Pitch or tone", "Rhythm", "Feel and expression", "Ready to learn"],
  },
  {
    id: "dance", name: "Dance", title: "Auditions for the dance team", about: "Any style is welcome. We look for energy, timing and people who practise.",
    prepare: "Wear clothes and shoes you can move in. Prepare 1 minute in your own style, with the music on your phone.",
    roles: ["Classical", "Hip-hop", "Contemporary", "Bollywood", "Folk", "Choreography"],
    form: [LEVEL, ask("Which styles have you danced?", { type: "short" }), ask("Link to a video", { type: "link", need: false }), ask("Do you have an injury we should know about?", { type: "short", need: false, help: "Only the audition team sees this. Leave it empty if you prefer to tell us in person." }), FREE],
    rounds: [{ name: "Learn a routine", about: "We teach a short routine, then you dance it in small groups." }, { name: "Your own style", about: "Dance your own 1 minute, then improvise to a song we play." }],
    criteria: ["Timing", "Technique", "Picks up steps", "Stage presence"],
  },
  {
    id: "drama", name: "Drama", title: "Auditions for the drama team", about: "Act, write, direct or work backstage. No experience is needed.",
    prepare: "Learn a short piece of 1 to 2 minutes in Hindi or English. Be ready to try it again in another mood.",
    roles: ["Acting", "Writing", "Direction", "Backstage and lights", "Costume and make-up"],
    form: [WHY, LEVEL, ask("Tell us about a character you would love to play", { type: "long", roles: ["Acting"] }), ask("Write four lines of dialogue between two strangers at a railway station", { type: "long", roles: ["Writing"] }), FREE],
    rounds: [{ name: "Your piece", about: "Perform what you prepared and repeat it with a change." }, { name: "Scene with others", about: "A small scene made on the spot with two or three people." }, { name: "Talk", about: "A short talk about time, interest and teamwork." }],
    criteria: ["Voice", "Expression and body", "Imagination", "Works with others"],
  },
  {
    id: "photo", name: "Photography and film", title: "Join the photography and film team", about: "A phone camera is enough. We care about how you see things.",
    prepare: "Choose your best photo, or a video under 60 seconds, that you made yourself. Be ready to tell its story.",
    roles: ["Photography", "Videography", "Editing", "Design"],
    form: [ask("Your best photo", { type: "photo", help: "It must be your own. Ask people in it before you send it." }), ask("What is the story behind it?", { type: "long" }), ask("What do you shoot or edit with?", { type: "short", help: "A phone is completely fine." }), ask("Link to more of your work", { type: "link", need: false }), FREE],
    rounds: [{ name: "Theme task", about: "You get a theme and two days to send your best shot." }, { name: "Talk", about: "We look at your work together." }],
    criteria: ["Eye for a picture", "Story", "Skill with tools", "Ready to learn"],
  },
  {
    id: "art", name: "Art and design", title: "Join the art and design team", about: "Painting, sketching, craft, posters or stage decoration: bring what you love.",
    prepare: "Bring two or three things you made, or photos of them.", roles: ["Sketching and painting", "Craft and decoration", "Digital design", "Rangoli and mehndi"],
    form: [ask("Show us something you made", { type: "photo" }), ask("What do you enjoy making most?", { type: "long" }), ask("Link to more of your work", { type: "link", need: false }), FREE],
    rounds: [{ name: "Make something", about: "One hour, one theme, materials from us." }], criteria: ["Idea", "Skill", "Finish"],
  },
  {
    id: "words", name: "Writing, debate and quiz", title: "Join the literary team", about: "For people who like words, questions and a good argument.",
    prepare: "Read about one thing you care about, and be ready to speak on it for 2 minutes.", roles: ["Writing and editing", "Debate", "Quiz", "Poetry", "Anchoring"],
    form: [ask("Tell us about something you changed your mind about", { type: "long" }), ask("Link to something you wrote", { type: "link", need: false, roles: ["Writing and editing", "Poetry"] }), ask("Which languages do you write or speak well?", { type: "many", options: ["Hindi", "English", "Urdu", "Awadhi", "Other"] }), FREE],
    rounds: [{ name: "Write", about: "30 minutes on a topic we give you." }, { name: "Speak", about: "A 2-minute talk and a few questions." }], criteria: ["Clear thinking", "Language", "Originality", "Listens to others"],
  },
  {
    id: "code", name: "Coding", title: "Recruitment for the coding team", about: "Solve problems, build projects and teach each other.",
    prepare: "Pick one thing you built or one problem you solved, and be ready to explain it. You may bring your own laptop.", roles: ["Competitive programming", "Web and apps", "AI and data", "Design", "Open source"],
    form: [ask("What have you built or solved that you are proud of?", { type: "long", help: "Small things count. Tell us what was hard." }), ask("Link to your code or profile", { type: "link", need: false, help: "GitHub, Codeforces, LeetCode or a live project." }), ask("Which languages or tools do you use?", { type: "short", need: false }), FREE],
    rounds: [{ name: "Short task", about: "A small problem you solve at home. Using the internet is allowed, copying is not." }, { name: "Talk", about: "Explain your solution and change one thing in it." }], criteria: ["Problem solving", "Explains clearly", "Curiosity", "Reliable"],
  },
  {
    id: "build", name: "Robotics and building", title: "Recruitment for the build team", about: "You learn on the job. We look for people who finish what they start.",
    prepare: "If you have built anything, bring it or a video of it. Come in closed shoes.", roles: ["Electronics", "Programming", "Mechanical design", "Fabrication", "Sponsorship and documents"],
    form: [ask("Have you built or repaired anything? Tell us about it", { type: "long" }), ask("A photo of it", { type: "photo", need: false }), ask("Which tools or software have you used?", { type: "short", need: false }), FREE],
    rounds: [{ name: "Written test", about: "Basic school physics and logic, 30 minutes." }, { name: "Hands-on task", about: "A small build in groups of three." }, { name: "Talk", about: "Interest, time and teamwork." }], criteria: ["Basics", "Hands-on skill", "Teamwork", "Commitment"],
  },
  {
    id: "team", name: "Organising team", title: "Join the organising team", about: "The people who make events happen: planning, publicity, sponsors and the stage.",
    prepare: "Think of one event you attended and how you would make it better.", roles: ["Events", "Publicity", "Sponsorship", "Hospitality", "Design and media"],
    form: [WHY, ask("Tell us about a time you got something done with others", { type: "long" }), ask("You have two days and no budget to fill a hall with 100 people. What do you do?", { type: "long" }), FREE],
    rounds: [{ name: "Group task", about: "Plan a small event with four others in 20 minutes." }, { name: "Talk", about: "A short interview." }], criteria: ["Takes responsibility", "Communication", "Ideas", "Works with others"],
  },
  {
    id: "sports", name: "Sports trials", title: "Trials for the college team", about: "Come and play. We choose a squad and a reserve list.",
    prepare: "Come in sports shoes, warm up before your time, and bring water.", roles: ["Cricket", "Football", "Basketball", "Volleyball", "Badminton", "Table tennis", "Kabaddi", "Athletics", "Chess"],
    form: [ask("What position or event do you play?", { type: "short" }), ask("Highest level you have played", { type: "one", options: ["For fun", "School", "District", "State or above"] }), ask("Do you have an injury we should know about?", { type: "short", need: false, help: "Only the selection team sees this." }), FREE],
    rounds: [{ name: "Skills", about: "Basic drills for your sport." }, { name: "Match", about: "A practice match with the squad." }], criteria: ["Skill", "Fitness", "Game sense", "Team spirit"],
  },
  {
    id: "service", name: "Social service", title: "Become a volunteer", about: "Teach, collect, plant, donate. Everyone who can give time is welcome.",
    prepare: "Nothing to prepare. Come and meet us.", roles: ["Teaching", "Donation drives", "Environment", "Health and blood donation", "Publicity"],
    form: [WHY, ask("How many hours a week can you give?", { type: "one", options: ["1 to 2", "3 to 5", "More than 5"] }), ask("Which languages can you teach in?", { type: "many", options: ["Hindi", "English", "Other"], need: false }), FREE],
    rounds: [{ name: "Meet us", about: "A friendly talk about what you would like to do." }], criteria: ["Cares", "Reliable", "Patience"],
  },
];
/** Fills in what a ready question leaves out. */
export const complete = (q: Ask, id: string): Question => ({ id, type: q.type ?? "long", label: q.label, help: q.help ?? "", options: q.options ?? [], need: q.need ?? true, roles: q.roles ?? [] });
/** The starting point that fits a club best, from its name and its kind. */
export function templateFor(club: { name: string; kind: string; about: string; wing: string }): string {
  const text = `${club.name} ${club.about}`.toLowerCase(), has = (r: RegExp) => r.test(text);
  if (club.wing === "sports" || club.kind === "Sports") return "sports";
  if (has(/danc/)) return "dance"; if (has(/music|sing|vocal/)) return "music"; if (has(/drama|theatre|play/)) return "drama";
  if (has(/photo|film|camera/)) return "photo"; if (has(/paint|art |craft|design/)) return "art"; if (has(/debate|litera|writ|quiz|poet|magazine/)) return "words";
  if (has(/robot|vehicle|drone|aviation|build/)) return "build"; if (has(/cod|program|software/)) return "code";
  return club.kind === "Social service" ? "service" : "team";
}
