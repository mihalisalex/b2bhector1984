-- The public ("anon") key could read every catalogue table straight from the database,
-- wholesale prices included. Nothing in the app needs that: every read and write goes through
-- the server with the service-role key, and photo uploads use short-lived signed URLs.
-- Storage policies are left alone (the photos themselves are public).

do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- Tables, sequences and functions added later start closed too.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public grant execute on functions to service_role;

notify pgrst, 'reload schema';
