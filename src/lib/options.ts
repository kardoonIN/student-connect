import { PROGRAMMES } from "../college/programmes";

// Kept apart from the subjects, so that forms in the browser do not download the whole subject list.
export { PROGRAMMES, type Programme } from "../college/programmes";

/** What students study now, by short name. This is what `users.branch` and `papers.branch` hold. */
export const BRANCHES = PROGRAMMES.map(p => p.short);
/** Alumni may have finished a course that the college no longer runs. */
export const ALUMNI_BRANCHES = [...BRANCHES, "IT", "Other"];
/** How long a course is. MCA, MBA and MTech take 2 years. */
export const yearsOf = (branch?: string) => PROGRAMMES.find(p => p.short === branch)?.years ?? 4;
export const semestersOf = (branch?: string) => Array.from({ length: yearsOf(branch) * 2 }, (_, i) => i + 1);

export const INTERESTS = ["Coding", "Robotics", "Design", "Music", "Dance", "Drama", "Photography", "Art", "Writing", "Debate", "Sports", "Gaming", "Social work", "Startups", "Research", "GATE", "Placements"] as const;
export const EXAM_TYPES = ["CT1", "CT2", "Makeup CT", "End semester"] as const;
export const STAGES = {
  applied: "Applied",
  shortlisted: "Shortlisted",
  audition: "Audition booked",
  waitlisted: "Waiting list",
  selected: "Selected",
  not_selected: "Not selected",
  withdrawn: "Withdrawn",
} as const;
