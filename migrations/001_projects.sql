create table if not exists projects (
  code text primary key,
  name text not null,
  plan jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  lock_name text,
  lock_token text,
  lock_heartbeat_at timestamptz,
  completed_at timestamptz,
  completed_by text,
  purge_at timestamptz
);

create table if not exists project_events (
  id bigint generated always as identity primary key,
  project_code text not null references projects (code) on delete cascade on update cascade,
  kind text not null,
  actor_name text not null,
  at timestamptz not null default now()
);

create index if not exists project_events_code_at on project_events (project_code, at desc);
