create table if not exists rate_limit_buckets (
  bucket_key text primary key,
  hits integer not null,
  window_start timestamptz not null
);
