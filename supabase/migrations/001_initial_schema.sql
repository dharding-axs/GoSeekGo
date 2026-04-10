create extension if not exists pgcrypto;

create table if not exists hunts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'ended')),
  mode text not null default 'solo' check (mode in ('solo', 'teams', 'casual')),
  host_user_id uuid,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);

create table if not exists targets (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  name text not null,
  description text,
  clue text,
  points integer not null default 10 check (points >= 0),
  reference_image_url text,
  zone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  display_name text not null,
  team_name text,
  joined_at timestamptz not null default now()
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  target_id uuid not null references targets(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  submission_image_url text not null,
  ai_result text not null default 'uncertain' check (ai_result in ('accepted', 'uncertain', 'rejected')),
  confidence_score numeric(4,3),
  judge_reason text,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  points_total integer not null default 0 check (points_total >= 0),
  items_found_count integer not null default 0 check (items_found_count >= 0),
  updated_at timestamptz not null default now(),
  unique (hunt_id, player_id)
);

create table if not exists target_claims (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  target_id uuid not null references targets(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  submission_id uuid not null references submissions(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  unique (hunt_id, target_id)
);

create table if not exists activity_events (
  id uuid primary key default gen_random_uuid(),
  hunt_id uuid not null references hunts(id) on delete cascade,
  player_id uuid references players(id) on delete set null,
  submission_id uuid references submissions(id) on delete set null,
  target_id uuid references targets(id) on delete set null,
  event_type text not null,
  event_text text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_targets_hunt_id on targets(hunt_id);
create index if not exists idx_players_hunt_id on players(hunt_id);
create index if not exists idx_submissions_hunt_id on submissions(hunt_id);
create index if not exists idx_submissions_target_id on submissions(target_id);
create index if not exists idx_submissions_player_id on submissions(player_id);
create index if not exists idx_scores_hunt_id on scores(hunt_id);
create index if not exists idx_scores_player_id on scores(player_id);
create index if not exists idx_target_claims_hunt_id on target_claims(hunt_id);
create index if not exists idx_target_claims_target_id on target_claims(target_id);
create index if not exists idx_activity_events_hunt_id on activity_events(hunt_id);
create index if not exists idx_activity_events_created_at on activity_events(created_at desc);
