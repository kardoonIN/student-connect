import { all, one, type Application, type Audition, type Channel, type DB, type Event, type Listing, type Notice, type Paper, type Placement, type Plan, type Post, type Role, type Talk, type Team, type User } from "./db";
import { sessionStart, todayIST } from "./format";
import { yearsOf } from "./options";

/** `hostel` is set only while the hostel's secretary has confirmed that this person lives there. */
export type Viewer = { user: User; roles: Role[]; hostel: number | null; /** Holds a council post, but has not set up two-step sign-in, so the post gives no powers yet. */ locked?: true };

/** Loads a person with only the roles that are active right now. Ended roles and suspended people get no powers. */
export function loadViewer(db: DB, userId: number): Viewer | null {
  const user = one<User>(db, "select * from users where id = ?", userId);
  if (!user) return null;
  const roles = user.suspended ? [] : all<Role>(db,
    `select * from roles where user_id = ? and datetime(starts_at) <= datetime('now')
     and (ends_at is null or datetime(ends_at) > datetime('now'))`, userId);
  const hostel = user.suspended ? undefined : one<{ hostel_id: number }>(db, "select hostel_id from hostel_members where user_id = ? and status = 'in' and (until is null or until >= date('now'))", userId);
  return { user, roles, hostel: hostel?.hostel_id ?? null };
}

const COUNCIL: Role["role"][] = ["general_secretary", "joint_secretary", "admin"];
/** The same person without their council posts. Every rule below then refuses council work by itself. */
export function lockCouncil(v: Viewer): Viewer {
  const roles = v.roles.filter(r => !COUNCIL.includes(r.role));
  return roles.length === v.roles.length ? v : { ...v, roles, locked: true };
}

type V = Viewer | null;

// The three council wings. Each has its own General Secretary. A post without a wing covers all of them.
export const WINGS = { cultural: "Arts and Cultural", sports: "Sports", technical: "Technical, Literary and Management" } as const;
export type Wing = keyof typeof WINGS;
export const isWing = (w: unknown): w is Wing => typeof w === "string" && Object.hasOwn(WINGS, w);

/** What a coordinator can let a core team member do. Coordinators can do all of it. */
export const POWERS = {
  page: "Edit the club page", posts: "Post updates and notices", events: "Post events and mark who came",
  auditions: "Run auditions and see applicants", members: "Add and remove members",
} as const;
export type Power = keyof typeof POWERS;

/** Confirmed by the council, after the person proved their email. */
export const isVerified = (v: V): v is Viewer => !!v && !!v.user.verified && !!v.user.email_ok && !v.user.suspended;
const holds = (v: V, test: (r: Role) => boolean) => isVerified(v) && v.roles.some(test);

/** General Secretary, Joint Secretary or platform admin, of any wing. */
export const isCouncil = (v: V) => holds(v, r => COUNCIL.includes(r.role));
/** General Secretary of any wing, or platform admin. */
export const isHead = (v: V) => holds(v, r => r.role === "general_secretary" || r.role === "admin");
export const isAdmin = (v: V) => holds(v, r => r.role === "admin");
const covers = (r: Role, wing: string | null) => r.wing === null || wing === null || r.wing === wing;
/** In the council team that looks after this wing. */
export const runsWing = (v: V, wing: string | null) => holds(v, r => r.role === "admin" || ((r.role === "general_secretary" || r.role === "joint_secretary") && covers(r, wing)));
/** Leads this wing. Nobody stands above the General Secretary, so what they add in their own wing is live at once and only recorded. */
export const headsWing = (v: V, wing: string | null) => holds(v, r => r.role === "admin" || (r.role === "general_secretary" && covers(r, wing)));

// Clubs
export const isCoordinator = (v: V, clubId: number | null) => clubId !== null && holds(v, r => r.role === "coordinator" && r.club_id === clubId);
/** Member, core team or coordinator. */
export const isMember = (v: V, clubId: number | null) => clubId !== null && holds(v, r => ["member", "core", "coordinator"].includes(r.role) && r.club_id === clubId);
export const canInClub = (v: V, clubId: number | null, power: Power) =>
  isCoordinator(v, clubId) || (clubId !== null && holds(v, r => r.role === "core" && r.club_id === clubId && (JSON.parse(r.can) as string[]).includes(power)));
/** Has something to do on the club's manage page. */
export const isClubTeam = (v: V, clubId: number | null) => (Object.keys(POWERS) as Power[]).some(p => canInClub(v, clubId, p));

/** The handover book is the club's own. The council has no way in. */
export const canReadBook = isClubTeam;
export const canWriteBook = (v: V, clubId: number) => canInClub(v, clubId, "page");

export const canEditClub = (v: V, club: { id: number; wing: string }) => canInClub(v, club.id, "page") || headsWing(v, club.wing);
/** Applicants' answers are private to the club's audition team. The council sees counts only. */
export const canRunAuditions = (v: V, clubId: number) => canInClub(v, clubId, "auditions");
export const canManageMembers = (v: V, clubId: number) => canInClub(v, clubId, "members");
export const canPostUpdate = (v: V, clubId: number) => canInClub(v, clubId, "posts");
export const canProposeClub = (v: V) => isVerified(v);
export const canDecideClub = (v: V, club: { proposed_by: number | null; wing: string }) => headsWing(v, club.wing) && v!.user.id !== club.proposed_by;

export function whyCannotApply(v: V, audition: Pick<Audition, "club_id" | "status" | "closes_on" | "draft" | "years">, existing?: Pick<Application, "stage">): string | null {
  if (!v) return "Sign in to apply.";
  if (!isVerified(v)) return "The council has to confirm your account before you can apply.";
  if (v.user.kind !== "student") return "Auditions are for current students. Alumni can join the club's open chat.";
  if (audition.draft || audition.status !== "open" || audition.closes_on < todayIST()) return "Applications are closed.";
  const years = JSON.parse(audition.years) as number[];
  if (years.length && !years.includes(v.user.year ?? 0)) return `This audition is only for year ${years.join(", ").replace(/, (\d)$/, " and $1")}.`;
  if (isMember(v, audition.club_id)) return "You are already in this club.";
  if (existing && existing.stage !== "withdrawn") return "You have already applied.";
  return null;
}

// Events and notices
export const canCreateEvent = (v: V, clubId: number | null) => (clubId === null ? isCouncil(v) : canInClub(v, clubId, "events"));
/** The council team of the event's wing decides, but never on an event they made or changed themselves. */
export const canDecideEvent = (v: V, e: Pick<Event, "created_by" | "wing"> & { changed_by?: number | null }) => runsWing(v, e.wing) && v!.user.id !== e.created_by && v!.user.id !== e.changed_by;
/** Clubs write to their own people. Without a club: the class representative to the class, the hostel team to the hostel, and the council to anyone. */
export function canPostNotice(v: V, clubId: number | null, audience: string): boolean {
  if (clubId !== null) return canInClub(v, clubId, "posts") && (audience === "members" || audience === "everyone");
  const [kind, a, b] = audience.split(":");
  if (kind === "class" && isClassRep(v, a, Number(b))) return true;
  if (kind === "hostel" && runsMess(v, Number(a))) return true;
  return isCouncil(v) && kind !== "members";
}

export function canSeeNotice(v: V, n: Notice): boolean {
  if (n.audience === "everyone") return true;
  if (!isVerified(v)) return false;
  if (n.created_by === v.user.id) return true;
  const [kind, a, b] = n.audience.split(":"), student = v.user.kind === "student";
  switch (kind) {
    case "members": return isMember(v, n.club_id);
    case "alumni": return !student;
    case "branch": return student && v.user.branch === a;
    // A class moves up in July and must not read what was written to the batch before it.
    case "class": return student && v.user.branch === a && v.user.year === Number(b) && n.created_at >= sessionStart();
    case "hostel": return v.hostel === Number(a);
    default: return student && kind === `year${v.user.year}`;
  }
}

// Classes, hostels, sports and fests
export const isClassRep = (v: V, branch: string, year: number | null) => holds(v, r => r.role === "class_rep" && r.branch === branch && r.year === year);
export const inClass = (v: V, branch: string, year: number | null) => isVerified(v) && v.user.kind === "student" && v.user.branch === branch && v.user.year === year;
/** Confirms who lives in a hostel and answers its issues. */
export const runsHostel = (v: V, hostelId: number) => holds(v, r => r.role === "mess_secretary" && r.hostel_id === hostelId) || isAdmin(v);
/** Writes the mess menu and reads the ratings. */
export const runsMess = (v: V, hostelId: number) => runsHostel(v, hostelId) || holds(v, r => r.role === "mess_member" && r.hostel_id === hostelId);
export const livesIn = (v: V, hostelId: number) => isVerified(v) && v.hostel === hostelId;
export const canRunMatches = (v: V) => runsWing(v, "sports");
export const canRunFest = (v: V, fest: { wing: string }) => runsWing(v, fest.wing);

// Chat
/** Year chats are for BTech. The 2-year courses have their branch and class chats, so an MBA first year is not among school leavers. */
export const hasYearChat = (v: Viewer) => v.user.kind === "student" && yearsOf(v.user.branch) === 4;
/** Reading and writing follow the same rule. Council members get no special access to private channels. */
export function canUseChannel(v: V, c: Channel, talk?: Talk, inGroup = false): boolean {
  if (!isVerified(v)) return false;
  const student = v.user.kind === "student";
  switch (c.kind) {
    case "campus": case "alumni": case "club_open": return true;
    case "year": return hasYearChat(v) && v.user.year === c.year;
    case "branch": return student && v.user.branch === c.branch;
    case "class": return student && v.user.branch === c.branch && v.user.year === c.year;
    case "hostel": return c.hostel_id !== null && v.hostel === c.hostel_id;
    case "club_members": return isMember(v, c.club_id);
    case "talk": return !!talk && talk.channel_id === c.id && talk.status === "accepted" && (talk.from_id === v.user.id || talk.to_id === v.user.id);
    case "group": case "plan": return inGroup;
    default: return false;
  }
}
export const canModerate = (v: V) => isCouncil(v);

// Teams, club updates and event entry
export const canStartTeam = (v: V) => isVerified(v);
export const ownsTeam = (v: V, t: Pick<Team, "created_by">) => isVerified(v) && t.created_by === v.user.id;
/** Women-only plans are for women the council has confirmed. Nobody else may even know that one exists. */
export const canStartPlan = (v: V, womenOnly = false) => isVerified(v) && (!womenOnly || v.user.women === "yes");
export const ownsPlan = (v: V, p: Pick<Plan, "created_by" | "women_only">) => canStartPlan(v, !!p.women_only) && p.created_by === v!.user.id;
export const canPostListing = (v: V) => isVerified(v);
export const ownsListing = (v: V, l: Pick<Listing, "user_id">) => isVerified(v) && l.user_id === v.user.id;
export const canSharePlacement = (v: V) => isVerified(v);
export const ownsPlacement = (v: V, p: Pick<Placement, "user_id">) => isVerified(v) && p.user_id === v.user.id;
export const canRemovePost = (v: V, p: Pick<Post, "club_id">) => canPostUpdate(v, p.club_id) || isCouncil(v);
/** Names of people who registered: only for the organisers. Others see the number, and which of their own contacts are going. */
export const canSeeAttendees = (v: V, e: Pick<Event, "club_id" | "wing">) => (e.club_id === null ? runsWing(v, e.wing) : canInClub(v, e.club_id, "events"));


// Study
export const canUploadPaper = (v: V) => isVerified(v);
export const canReviewPaper = (v: V, p: Pick<Paper, "uploaded_by">) => isCouncil(v) && v!.user.id !== p.uploaded_by;
export const canOpenPaper = (v: V, p: Paper) =>
  isVerified(v) && (p.status === "approved" || p.uploaded_by === v.user.id || isCouncil(v));

// People and roles
export const canVerifyPeople = (v: V, personId: number) => isCouncil(v) && v!.user.id !== personId;
/** Only an admin can suspend someone who holds a council post, so one General Secretary can never lock out or take over another. */
export const canSuspend = (v: V, personId: number, personInCouncil: boolean) => isHead(v) && v!.user.id !== personId && (!personInCouncil || isAdmin(v));
/** Giving a new password link means checking who someone is. The same people who can suspend can do it. */
export const canResetPassword = canSuspend;
export type RoleScope = { club_id?: number | null; wing?: string | null; hostel_id?: number | null; branch?: string | null; year?: number | null };
/**
 * Who may give or end a post. Never for oneself, and nobody can make another admin here.
 * The admin gives every post. A General Secretary gives the ones below them in their own wing. For club posts, `wing` is the club's wing.
 */
export function canGiveRole(v: V, role: Role["role"], personId: number, scope: RoleScope): boolean {
  if (!isVerified(v) || v.user.id === personId || role === "admin") return false;
  switch (role) {
    case "general_secretary": return isAdmin(v);
    case "joint_secretary": return !!scope.wing && headsWing(v, scope.wing) || isAdmin(v);
    case "coordinator": return !!scope.club_id && headsWing(v, scope.wing ?? null);
    case "core": return !!scope.club_id && isCoordinator(v, scope.club_id);
    case "member": return !!scope.club_id && canManageMembers(v, scope.club_id);
    case "mess_secretary": return !!scope.hostel_id && isHead(v);
    case "mess_member": return !!scope.hostel_id && (isHead(v) || runsHostel(v, scope.hostel_id));
    case "class_rep": return !!scope.branch && !!scope.year && isCouncil(v);
  }
}
/** Opens the list of who holds which post. A mess secretary sees only their own hostel there. */
export const canSeePosts = (v: V) => isCouncil(v) || holds(v, r => r.role === "mess_secretary");
export const canSeeAuditLog = (v: V) => isHead(v);
