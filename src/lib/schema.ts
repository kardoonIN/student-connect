// shortcut: SQLite file on this PC with access rules checked in src/lib/permissions.ts on the server,
// move to Postgres with row level security before real students use it.
export const SCHEMA = `
create table if not exists users (
  id integer primary key,
  name text not null,
  email text not null unique,
  password_hash text,
  kind text not null check (kind in ('student','alumni')),
  year integer check (year between 1 and 4),
  branch text not null,
  passout_year integer,
  bio text not null default '',
  listed integer not null default 0,
  verified integer not null default 0,
  suspended integer not null default 0,
  created_at text not null default (datetime('now'))
);

-- Powers. A role can belong to one club and always can end.
create table if not exists roles (
  id integer primary key,
  user_id integer not null references users(id) on delete cascade,
  role text not null check (role in ('member','coordinator','joint_secretary','general_secretary','admin')),
  club_id integer references clubs(id) on delete cascade,
  title text,
  starts_at text not null default (datetime('now')),
  ends_at text
);

create table if not exists sessions (
  token text primary key,
  user_id integer not null references users(id) on delete cascade,
  expires_at text not null
);

create table if not exists clubs (
  id integer primary key,
  slug text not null unique,
  name text not null,
  kind text not null default 'Club',
  tagline text not null default '',
  about text not null default '',
  palette text not null default 'chalk',
  texture text not null default 'dots',
  instagram text not null default '',
  website text not null default '',
  how_to_join text not null default '',
  status text not null default 'active' check (status in ('pending','active','rejected')),
  proposed_by integer references users(id),
  proposal_note text not null default '',
  decided_by integer references users(id),
  created_at text not null default (datetime('now'))
);

create table if not exists follows (
  user_id integer not null references users(id) on delete cascade,
  club_id integer not null references clubs(id) on delete cascade,
  primary key (user_id, club_id)
);

create table if not exists auditions (
  id integer primary key,
  club_id integer not null references clubs(id) on delete cascade,
  title text not null,
  about text not null default '',
  roles text not null default '[]',
  questions text not null default '[]',
  closes_on text not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_by integer references users(id),
  created_at text not null default (datetime('now'))
);

create table if not exists applications (
  id integer primary key,
  audition_id integer not null references auditions(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  role text not null default '',
  answers text not null default '[]',
  stage text not null default 'applied' check (stage in ('applied','shortlisted','audition','selected','not_selected','withdrawn')),
  slot text not null default '',
  note_to_applicant text not null default '',
  created_at text not null default (datetime('now')),
  updated_at text not null default (datetime('now')),
  unique (audition_id, user_id)
);

create table if not exists events (
  id integer primary key,
  club_id integer references clubs(id) on delete cascade,
  title text not null,
  about text not null default '',
  starts_at text not null,
  ends_at text not null,
  venue text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  created_by integer not null references users(id),
  decided_by integer references users(id),
  decision_note text not null default '',
  created_at text not null default (datetime('now'))
);

create table if not exists rsvps (
  event_id integer not null references events(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  primary key (event_id, user_id)
);

create table if not exists notices (
  id integer primary key,
  club_id integer references clubs(id) on delete cascade,
  title text not null,
  body text not null,
  audience text not null default 'everyone' check (audience in ('everyone','members','year1','year2','year3','year4','alumni')),
  urgent integer not null default 0,
  created_by integer not null references users(id),
  created_at text not null default (datetime('now'))
);

create table if not exists channels (
  id integer primary key,
  slug text not null unique,
  name text not null,
  about text not null default '',
  kind text not null check (kind in ('campus','year','alumni','club_open','club_members','talk')),
  club_id integer references clubs(id) on delete cascade,
  year integer
);

-- A private talk is a channel between two people. It opens only after the second person accepts.
create table if not exists talks (
  channel_id integer primary key references channels(id) on delete cascade,
  from_id integer not null references users(id) on delete cascade,
  to_id integer not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at text not null default (datetime('now')),
  unique (from_id, to_id)
);

create table if not exists messages (
  id integer primary key,
  channel_id integer not null references channels(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  body text not null,
  hidden integer not null default 0,
  created_at text not null default (datetime('now'))
);

create table if not exists reports (
  id integer primary key,
  message_id integer not null references messages(id) on delete cascade,
  reporter_id integer not null references users(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open','removed','kept')),
  decided_by integer references users(id),
  created_at text not null default (datetime('now')),
  unique (message_id, reporter_id)
);

create table if not exists blocks (
  user_id integer not null references users(id) on delete cascade,
  blocked_id integer not null references users(id) on delete cascade,
  primary key (user_id, blocked_id)
);

create table if not exists papers (
  id integer primary key,
  subject text not null,
  branch text not null,
  semester integer not null check (semester between 1 and 8),
  exam_type text not null check (exam_type in ('End semester','Mid semester','Quiz')),
  year integer not null,
  file_name text,
  size_bytes integer not null default 0,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  uploaded_by integer not null references users(id),
  reviewed_by integer references users(id),
  review_note text not null default '',
  created_at text not null default (datetime('now'))
);

create table if not exists saved_papers (
  user_id integer not null references users(id) on delete cascade,
  paper_id integer not null references papers(id) on delete cascade,
  primary key (user_id, paper_id)
);

create table if not exists notifications (
  id integer primary key,
  user_id integer not null references users(id) on delete cascade,
  text text not null,
  link text not null default '/',
  read integer not null default 0,
  created_at text not null default (datetime('now'))
);

create table if not exists audit_log (
  id integer primary key,
  actor_id integer references users(id),
  action text not null,
  target text not null,
  detail text not null default '',
  created_at text not null default (datetime('now'))
);

create index if not exists messages_channel on messages(channel_id, id);
create index if not exists messages_user on messages(user_id, created_at);
create index if not exists notifications_user on notifications(user_id, read);
create index if not exists papers_search on papers(status, branch, semester);
`;
