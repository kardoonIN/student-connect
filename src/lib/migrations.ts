import type { DatabaseSync } from "node:sqlite";
import { addLaterCampus, setUpCampus } from "./campus-setup";
import { applyClubFacts } from "./club-facts";
import { lock } from "./secrets";

// Changes to the database after the first version, oldest first. Never edit one that has been released; add a new one.
export const MIGRATIONS: (string | ((db: DatabaseSync) => void))[] = [
  `
  -- People: what they do, what they like, and what they can help others with.
  alter table users add column headline text not null default '';
  alter table users add column interests text not null default '[]';
  alter table users add column can_help text not null default '';
  -- Where a club's description comes from. Empty once the club has written its own.
  alter table clubs add column source text not null default '';
  alter table rsvps add column checked_in_at text;

  -- Chat: groups, replies, reactions and what each person has read.
  create table channels_new (
    id integer primary key, slug text not null unique, name text not null, about text not null default '',
    kind text not null check (kind in ('campus','year','alumni','club_open','club_members','talk','group')),
    club_id integer references clubs(id) on delete cascade, year integer
  );
  insert into channels_new select id, slug, name, about, kind, club_id, year from channels;
  drop table channels;
  alter table channels_new rename to channels;
  alter table messages add column reply_to integer references messages(id) on delete set null;
  create table reactions (
    message_id integer not null references messages(id) on delete cascade,
    user_id integer not null references users(id) on delete cascade,
    emoji text not null, primary key (message_id, user_id, emoji)
  );
  create table reads (
    user_id integer not null references users(id) on delete cascade,
    channel_id integer not null references channels(id) on delete cascade,
    last_id integer not null default 0, primary key (user_id, channel_id)
  );

  -- Team up: someone looks for people, others ask to join, the group gets its own chat.
  create table teams (
    id integer primary key, title text not null, about text not null,
    kind text not null check (kind in ('Project','Hackathon','Study','Sports','Event','Other')),
    places integer not null check (places between 1 and 20), closes_on text not null,
    status text not null default 'open' check (status in ('open','closed','removed')),
    created_by integer not null references users(id),
    channel_id integer not null references channels(id),
    created_at text not null default (datetime('now'))
  );
  create table team_members (
    team_id integer not null references teams(id) on delete cascade,
    user_id integer not null references users(id) on delete cascade,
    status text not null check (status in ('asked','in','declined','left')),
    note text not null default '', created_at text not null default (datetime('now')),
    primary key (team_id, user_id)
  );

  -- Club updates with an optional photo.
  create table posts (
    id integer primary key, club_id integer not null references clubs(id) on delete cascade,
    author_id integer not null references users(id), body text not null,
    photo text, photo_w integer, photo_h integer, photo_alt text not null default '',
    hidden integer not null default 0, created_at text not null default (datetime('now'))
  );
  create table likes (
    post_id integer not null references posts(id) on delete cascade,
    user_id integer not null references users(id) on delete cascade, primary key (post_id, user_id)
  );

  -- Reports about a person, a team or a club update. Chat messages keep their own table.
  create table flags (
    id integer primary key, kind text not null check (kind in ('person','team','post')), target_id integer not null,
    reporter_id integer not null references users(id) on delete cascade, reason text not null, detail text not null default '',
    status text not null default 'open' check (status in ('open','acted','kept')), decided_by integer references users(id),
    created_at text not null default (datetime('now')), unique (kind, target_id, reporter_id)
  );
  -- One-time links to set a new password, given out by the council. Only a hash is stored.
  create table resets (
    token_hash text primary key, user_id integer not null references users(id) on delete cascade,
    created_by integer not null references users(id), expires_at text not null
  );
  create index posts_club on posts(club_id, id);
  create index team_members_user on team_members(user_id, status);
  `,
  applyClubFacts,
  `
  -- Roles: posts for council wings, hostels and classes, and club team members with chosen powers.
  -- The list of role names now lives in permissions.ts, so a new one needs no table change.
  create table roles_new (
    id integer primary key, user_id integer not null references users(id) on delete cascade, role text not null,
    club_id integer references clubs(id) on delete cascade, wing text, hostel_id integer references hostels(id) on delete cascade,
    branch text, year integer, can text not null default '[]', title text,
    starts_at text not null default (datetime('now')), ends_at text
  );
  insert into roles_new (id, user_id, role, club_id, title, starts_at, ends_at) select id, user_id, role, club_id, title, starts_at, ends_at from roles;
  drop table roles; alter table roles_new rename to roles;
  create index roles_user on roles(user_id);

  -- People: contact for identity checks, home city, birthday without the year, and who may see what.
  alter table users add column phone text not null default '';
  alter table users add column email_ok integer not null default 1;
  alter table users add column city text not null default '';
  alter table users add column birthday text not null default '';
  alter table users add column privacy text not null default '{}';
  alter table users add column asks_from text not null default 'everyone';
  create table email_codes (user_id integer primary key references users(id) on delete cascade, code_hash text not null, tries integer not null default 0, expires_at text not null);
  create table outbox (id integer primary key, to_email text not null, subject text not null, body text not null, created_at text not null default (datetime('now')));
  create table circle (
    owner_id integer not null references users(id) on delete cascade, member_id integer not null references users(id) on delete cascade,
    created_at text not null default (datetime('now')), primary key (owner_id, member_id)
  );
  -- Short posts to close people that disappear after a day.
  create table moments (
    id integer primary key, user_id integer not null references users(id) on delete cascade, body text not null default '',
    photo text, photo_w integer, photo_h integer, photo_alt text not null default '', audience text not null default 'circle',
    created_at text not null default (datetime('now')), expires_at text not null
  );
  create table birthday_wishes (to_id integer not null references users(id) on delete cascade, from_id integer not null references users(id) on delete cascade, year integer not null, primary key (to_id, from_id, year));
  -- Wrong branch or year: the person asks, the council checks. Changes the chats a person is in.
  create table detail_changes (
    id integer primary key, user_id integer not null references users(id) on delete cascade, branch text not null, year integer, reason text not null,
    status text not null default 'open', decided_by integer references users(id), created_at text not null default (datetime('now'))
  );

  -- Hostels. Living there is confirmed by the hostel's own secretary, and never shown to people outside it.
  create table hostels (id integer primary key, slug text not null unique, name text not null, for_whom text not null default 'unknown', about text not null default '', mess_note text not null default '');
  create table hostel_members (
    user_id integer primary key references users(id) on delete cascade, hostel_id integer not null references hostels(id) on delete cascade,
    status text not null default 'asked', decided_by integer references users(id), until text, created_at text not null default (datetime('now'))
  );
  create table mess_menu (hostel_id integer not null references hostels(id) on delete cascade, day integer not null, meal text not null, items text not null, primary key (hostel_id, day, meal));
  create table mess_ratings (
    hostel_id integer not null references hostels(id) on delete cascade, user_id integer not null references users(id) on delete cascade, day text not null, meal text not null,
    stars integer not null, note text not null default '', primary key (hostel_id, user_id, day, meal)
  );
  create table hostel_issues (
    id integer primary key, hostel_id integer not null references hostels(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
    kind text not null, place text not null default '', text text not null, status text not null default 'open', reply text not null default '',
    created_at text not null default (datetime('now')), updated_at text not null default (datetime('now'))
  );
  create table issue_votes (issue_id integer not null references hostel_issues(id) on delete cascade, user_id integer not null references users(id) on delete cascade, primary key (issue_id, user_id));

  -- Channels for a branch, a class (branch and year), a hostel and a plan. Kinds are checked in permissions.ts.
  create table channels_new (
    id integer primary key, slug text not null unique, name text not null, about text not null default '', kind text not null,
    club_id integer references clubs(id) on delete cascade, year integer, branch text, hostel_id integer references hostels(id) on delete cascade
  );
  insert into channels_new (id, slug, name, about, kind, club_id, year) select id, slug, name, about, kind, club_id, year from channels;
  drop table channels; alter table channels_new rename to channels;

  -- What the class has to do: tests, assignments, labs. Written by the class representative.
  create table class_items (
    id integer primary key, branch text not null, year integer not null, kind text not null, title text not null, note text not null default '', due_on text not null, due_time text not null default '',
    created_by integer not null references users(id), created_at text not null default (datetime('now'))
  );

  -- Going somewhere together: a journey home or back, or an outing. Each has its own chat.
  create table plans (
    id integer primary key, kind text not null, type text not null, title text not null, about text not null default '',
    from_place text not null default '', to_place text not null default '', on_date text not null, at_time text not null default '',
    transport text not null default '', number text not null default '', places integer, audience text not null default 'everyone', join_by text not null default 'open',
    status text not null default 'open', created_by integer not null references users(id), channel_id integer not null references channels(id), created_at text not null default (datetime('now'))
  );
  create table plan_members (plan_id integer not null references plans(id) on delete cascade, user_id integer not null references users(id) on delete cascade, status text not null, note text not null default '', created_at text not null default (datetime('now')), primary key (plan_id, user_id));
  create index plans_date on plans(kind, status, on_date);

  -- Clubs and events belong to a council wing. Its General Secretary decides on them.
  alter table clubs add column wing text not null default 'cultural';
  update clubs set wing = 'sports' where kind = 'Sports';
  update clubs set wing = 'technical' where kind in ('Technical', 'Society');
  alter table events add column wing text;
  update events set wing = (select wing from clubs c where c.id = events.club_id);
  alter table events add column fest_id integer references fests(id) on delete set null;
  create table fests (
    id integer primary key, slug text not null unique, name text not null, tagline text not null default '', about text not null default '', wing text not null default 'cultural',
    palette text not null default 'jamun', texture text not null default 'bursts', starts_on text, ends_on text, status text not null default 'planned',
    website text not null default '', instagram text not null default '', month text not null default '', source text not null default ''
  );
  create table fest_helpers (fest_id integer not null references fests(id) on delete cascade, user_id integer not null references users(id) on delete cascade, area text not null, note text not null default '', status text not null default 'asked', created_at text not null default (datetime('now')), primary key (fest_id, user_id));

  -- Sports: matches with live scores.
  create table matches (
    id integer primary key, sport text not null, title text not null default '', stage text not null default '', fest_id integer references fests(id) on delete set null,
    side_a text not null, side_b text not null, score_a text not null default '', score_b text not null default '', winner text not null default '', note text not null default '',
    starts_at text not null, venue text not null default '', status text not null default 'planned', created_by integer not null references users(id), updated_at text not null default (datetime('now'))
  );

  -- Auditions: slots people book themselves, and marks from the club team that applicants never see.
  create table audition_slots (id integer primary key, audition_id integer not null references auditions(id) on delete cascade, starts_at text not null, ends_at text not null, venue text not null, places integer not null default 1);
  alter table applications add column slot_id integer references audition_slots(id) on delete set null;
  create table application_marks (application_id integer not null references applications(id) on delete cascade, user_id integer not null references users(id) on delete cascade, stars integer not null, note text not null default '', updated_at text not null default (datetime('now')), primary key (application_id, user_id));

  -- Notices can also go to a branch, a class or a hostel ("branch:CSE", "class:CSE:2", "hostel:3").
  create table notices_new (
    id integer primary key, club_id integer references clubs(id) on delete cascade, title text not null, body text not null, audience text not null default 'everyone',
    urgent integer not null default 0, created_by integer not null references users(id), created_at text not null default (datetime('now'))
  );
  insert into notices_new select id, club_id, title, body, audience, urgent, created_by, created_at from notices;
  drop table notices; alter table notices_new rename to notices;

  -- Papers: CT1, CT2, Makeup CT and End semester. Older papers keep their old name.
  create table papers_new (
    id integer primary key, subject text not null, branch text not null, semester integer not null, exam_type text not null, year integer not null, file_name text, size_bytes integer not null default 0,
    status text not null default 'pending', uploaded_by integer not null references users(id), reviewed_by integer references users(id), review_note text not null default '', created_at text not null default (datetime('now'))
  );
  insert into papers_new select id, subject, branch, semester, exam_type, year, file_name, size_bytes, status, uploaded_by, reviewed_by, review_note, created_at from papers;
  drop table papers; alter table papers_new rename to papers;
  create index papers_find on papers(status, branch, semester);
  `,
  setUpCampus,
  `
  -- Auditions: a form with kinds of questions, rounds, what the team marks, and results that go out together.
  alter table auditions add column form text not null default '[]';
  update auditions set form = (select json_group_array(json_object('id', 'q' || key, 'type', 'long', 'label', trim(replace(value, '(optional)', '')), 'help', '', 'options', json('[]'),
    'need', json(case when lower(value) like '%(optional)%' then 'false' else 'true' end), 'roles', json('[]'))) from json_each(auditions.questions));
  alter table auditions add column rounds text not null default '[]';
  alter table auditions add column criteria text not null default '[]';
  alter table auditions add column years text not null default '[]';
  alter table auditions add column prepare text not null default '';
  alter table auditions add column results_on text not null default '';
  alter table auditions add column places integer;
  alter table auditions add column draft integer not null default 0;
  create table applications_new (
    id integer primary key, audition_id integer not null references auditions(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
    role text not null default '', role2 text not null default '', answers text not null default '{}', stage text not null default 'applied', round integer not null default 1,
    slot text not null default '', slot_id integer references audition_slots(id) on delete set null, came integer, decision text not null default '', decision_note text not null default '',
    note_to_applicant text not null default '', created_at text not null default (datetime('now')), updated_at text not null default (datetime('now')), unique (audition_id, user_id)
  );
  insert into applications_new (id, audition_id, user_id, role, answers, stage, slot, slot_id, note_to_applicant, created_at, updated_at)
    select id, audition_id, user_id, role, (select json_group_object('q' || key, value) from json_each(applications.answers)), stage, slot, slot_id, note_to_applicant, created_at, updated_at from applications;
  drop table applications; alter table applications_new rename to applications;
  create index applications_user on applications(user_id, stage);
  alter table audition_slots add column round integer not null default 1;
  alter table application_marks add column scores text not null default '{}';
  alter table application_marks add column aside integer not null default 0;

  -- People: when they accepted the rules, and the women-only choice, which the council confirms and nobody else sees.
  alter table users add column terms_at text not null default '';
  alter table users add column women text not null default '';
  alter table users add column wished_year integer not null default 0;

  -- Going together: women-only plans, a meeting point only for people who are in, and what it may cost.
  alter table plans add column women_only integer not null default 0;
  alter table plans add column meet text not null default '';
  alter table plans add column cost text not null default '';
  alter table teams add column skills text not null default '[]';
  alter table events add column places integer;
  alter table events add column kind text not null default '';
  alter table hostels add column mess_times text not null default '';
  alter table hostels add column rules text not null default '';

  -- Reports can be about more kinds of things. The kinds are checked in flags.ts.
  create table flags_new (
    id integer primary key, kind text not null, target_id integer not null, reporter_id integer not null references users(id) on delete cascade, reason text not null, detail text not null default '',
    status text not null default 'open', decided_by integer references users(id), created_at text not null default (datetime('now')), unique (kind, target_id, reporter_id)
  );
  insert into flags_new (id, kind, target_id, reporter_id, reason, detail, status, decided_by, created_at) select id, kind, target_id, reporter_id, reason, detail, status, decided_by, created_at from flags;
  drop table flags; alter table flags_new rename to flags;

  -- Lost and found, and things students pass on to each other. No payments here.
  create table listings (
    id integer primary key, user_id integer not null references users(id) on delete cascade, kind text not null, title text not null, about text not null default '', place text not null default '', price integer,
    photo text, photo_w integer, photo_h integer, photo_alt text not null default '', status text not null default 'open', created_at text not null default (datetime('now'))
  );
  `,
  addLaterCampus,
  // A wrong name is corrected the same way as a wrong branch.
  "alter table detail_changes add column new_name text not null default ''",
  // The hostel posts are called mess secretary and mess members.
  `
  update roles set role = 'mess_member', title = case when title = 'Mess secretary' then 'Mess member' else title end where role = 'mess_secretary';
  update roles set role = 'mess_secretary', title = case when title = 'Hostel secretary' then 'Mess secretary' else title end where role = 'hostel_secretary';
  update channels set about = replace(about, 'the hostel''s secretary has', 'the hostel''s mess secretary has') where kind = 'hostel';
  `,
  // Changing an event. `changes` holds a new version that waits for the council while people still see the approved one.
  `
  alter table events add column changes text not null default '';
  alter table events add column changed_by integer references users(id);
  alter table events add column edits integer not null default 0;
  `,
  // Offers that students and alumni share about themselves. `pay` is optional: rupees a year for a job, a month for an internship.
  `
  create table placements (
    id integer primary key, user_id integer not null references users(id) on delete cascade, kind text not null, company text not null, role text not null, year integer not null, pay integer,
    way text not null, rounds text not null default '', tips text not null default '', status text not null default 'open', created_at text not null default (datetime('now'))
  );
  `,
  // Two-step sign-in, the first-day guide, and papers that people ask for.
  `
  create table two_steps (user_id integer primary key references users(id) on delete cascade, secret text not null, session text not null, on_at text, last_step integer not null default 0, tries integer not null default 0, wait_until text);
  create table spare_codes (user_id integer not null references users(id) on delete cascade, code_hash text not null, primary key (user_id, code_hash));
  alter table sessions add column second integer not null default 0;
  alter table users add column guide text not null default '';
  create table paper_wants (
    user_id integer not null references users(id) on delete cascade, subject text not null collate nocase, branch text not null, semester integer not null, exam_type text not null default '',
    created_at text not null default (datetime('now')), primary key (user_id, subject, branch, semester, exam_type)
  );
  `,
  // Passes that work once. An event pass is the registration itself. A fest pass is taken when the team opens them.
  `
  alter table rsvps add column code text;
  update rsvps set code = hex(randomblob(5));
  create unique index rsvps_code on rsvps(code);
  alter table rsvps add column checked_by integer references users(id);
  create table event_helpers (event_id integer not null references events(id) on delete cascade, user_id integer not null references users(id) on delete cascade, added_by integer not null references users(id), primary key (event_id, user_id));
  alter table fests add column passes integer not null default 0;
  create table fest_passes (
    fest_id integer not null references fests(id) on delete cascade, user_id integer not null references users(id) on delete cascade, code text not null unique,
    created_at text not null default (datetime('now')), checked_in_at text, checked_by integer references users(id), primary key (fest_id, user_id)
  );
  `,

  // 13: a message from the fest's team on a fest day, and the handover book of each club.
  `
  alter table fests add column alert text not null default '';
  alter table fests add column alert_at text;
  create table club_book (
    id integer primary key, club_id integer not null references clubs(id) on delete cascade, kind text not null check (kind in ('plan','know','ask')),
    month integer check (month between 1 and 12), title text not null, body text not null default '', done_at text,
    updated_by integer references users(id), updated_at text not null default (datetime('now'))
  );
  create index club_book_club on club_book(club_id);
  `,
  // 14: Exam mode. The last day it is on, and the last test day for which the student said no.
  `
  alter table users add column exam_until text not null default '';
  alter table users add column exam_no text not null default '';
  `,
  // 15: The keys of authenticator apps are locked. Until now they could be read in the database and in every copy of it.
  db => {
    for (const r of db.prepare("select user_id, secret from two_steps").all() as { user_id: number; secret: string }[])
      db.prepare("update two_steps set secret = ? where user_id = ?").run(lock(r.secret, `two-step:${r.user_id}`), r.user_id);
  },
  // 16: A record nobody can change, a list of signed-in devices, halls with all their names, the queue of a full event, and alerts that can wait, be put away or be left out.
  `
  create trigger audit_no_change before update on audit_log begin select raise(abort, 'The activity record cannot be changed.'); end;
  create trigger audit_no_delete before delete on audit_log begin select raise(abort, 'The activity record cannot be erased.'); end;
  alter table sessions add column device text not null default '';
  alter table sessions add column seen_at text not null default '';
  update sessions set seen_at = datetime('now');
  create table halls (
    id integer primary key, name text not null, also text not null default '[]', building text not null default '', access text not null default '',
    retired integer not null default 0, added_by integer references users(id), created_at text not null default (datetime('now'))
  );
  create table event_waits (
    id integer primary key autoincrement, event_id integer not null references events(id) on delete cascade, user_id integer not null references users(id) on delete cascade,
    offered_until text, created_at text not null default (datetime('now')), unique (event_id, user_id)
  );
  alter table users add column alerts text not null default '';
  alter table notifications add column topic text not null default '';
  alter table notifications add column show_at text;
  alter table notifications add column archived integer not null default 0;
  create table mutes (user_id integer not null references users(id) on delete cascade, channel_id integer not null references channels(id) on delete cascade, primary key (user_id, channel_id));
  create index rsvps_user on rsvps(user_id);
  `,
  // Kept empty, so that the numbers of later steps stay the same.
  "select 1",
  `
  create table verification_mail (
    id text primary key,
    user_id integer not null unique references email_codes(user_id) on delete cascade,
    recipient text not null,
    subject text not null,
    payload text not null,
    attempts integer not null default 0,
    due_at text not null default (datetime('now'))
  );
  create index verification_mail_due on verification_mail(due_at);
  `,
];

/** Brings any database up to date. Safe to run on every start. */
export function migrate(db: DatabaseSync, fresh: boolean) {
  const { user_version: at } = db.prepare("pragma user_version").get() as { user_version: number };
  if (at >= MIGRATIONS.length) return;
  db.exec("pragma foreign_keys = off");
  for (let i = at; i < MIGRATIONS.length; i++) {
    const step = MIGRATIONS[i];
    db.exec("begin");
    try {
      if (typeof step === "string") db.exec(step);
      else if (!fresh) step(db); // A fresh database gets the same data from the seed.
      db.exec(`pragma user_version = ${i + 1}`);
      db.exec("commit");
    } catch (e) { db.exec("rollback"); throw e; }
  }
  db.exec("pragma foreign_keys = on");
}
