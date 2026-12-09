create table if not exists owner_code_failures (
  project_code text primary key references projects (code) on delete cascade on update cascade,
  failures integer not null,
  window_start timestamptz not null
);
