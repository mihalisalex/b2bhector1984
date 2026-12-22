-- Counts sign-in, password-reset and application attempts in one place. They used to be counted
-- in each server's memory, so spreading attempts over servers (or waiting for a deploy) gave
-- more of them. Keys are hashes: no IP or email is stored readable. Additive only.
create table if not exists rate_limits (
  key text primary key,
  hits integer not null,
  reset_at timestamptz not null
);
alter table rate_limits enable row level security;
revoke all on rate_limits from anon, authenticated;
grant select, insert, update, delete on rate_limits to service_role;

-- Counts one hit and returns the seconds left to wait, 0 while within the limit.
create or replace function hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns integer
language plpgsql
set search_path = public
as $$
declare r rate_limits;
begin
  delete from rate_limits where reset_at < now() - interval '1 day';
  insert into rate_limits as l (key, hits, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits = case when l.reset_at <= now() then 1 else l.hits + 1 end,
    reset_at = case when l.reset_at <= now() then excluded.reset_at else l.reset_at end
  returning * into r;
  if r.hits <= p_limit then return 0; end if;
  return greatest(1, ceil(extract(epoch from r.reset_at - now()))::integer);
end $$;

-- Takes back one hit, for an attempt that turned out to be fine.
create or replace function refund_rate_limit(p_key text)
returns void
language sql
set search_path = public
as $$ update rate_limits set hits = greatest(hits - 1, 0) where key = p_key $$;

revoke execute on function hit_rate_limit(text, integer, integer), refund_rate_limit(text) from public, anon, authenticated;
grant execute on function hit_rate_limit(text, integer, integer), refund_rate_limit(text) to service_role;

notify pgrst, 'reload schema';
