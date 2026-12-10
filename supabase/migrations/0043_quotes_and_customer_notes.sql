-- Saved proformas, the owner's private notes per customer, and the two summaries the
-- admin's "Today" page reads. Additive only.

alter table accounts add column if not exists admin_notes text;

-- A proforma that was emailed or downloaded from /admin/proforma. `draft` is what was typed
-- (so it can be reopened), `lines` the priced lines as quoted (so an order made from it keeps
-- the quoted prices). Still not an order: nothing here touches stock.
create table if not exists quotes (
  id text primary key,
  account_id text references accounts(id) on delete set null,
  business_name text not null,
  contact_name text,
  email text,
  locale text not null,
  terms text not null check (terms in ('prepay', 'net30', 'net60')),
  draft jsonb not null,
  lines jsonb not null,
  draft_key text not null,
  emailed_at timestamptz,
  status text not null default 'open' check (status in ('open', 'ordered', 'declined')),
  order_id text references orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists quotes_account_id_idx on quotes (account_id);
create index if not exists quotes_created_at_idx on quotes (created_at desc);
alter table quotes enable row level security;
-- No policies: only the server reads and writes it, with the service-role key.

create or replace function admin_style_view_counts(p_since timestamptz)
returns table (style_id text, shop_views bigint, visitor_views bigint)
language sql stable set search_path = public as $$
  select v.style_id, count(v.account_id), count(*) - count(v.account_id)
  from style_views v where v.viewed_at >= p_since
  group by v.style_id;
$$;

create or replace function admin_last_views()
returns table (account_id text, last_viewed timestamptz)
language sql stable set search_path = public as $$
  select v.account_id, max(v.viewed_at) from style_views v
  where v.account_id is not null group by v.account_id;
$$;

revoke execute on function admin_style_view_counts(timestamptz) from public, anon, authenticated;
revoke execute on function admin_last_views() from public, anon, authenticated;
grant execute on function admin_style_view_counts(timestamptz) to service_role;
grant execute on function admin_last_views() to service_role;

notify pgrst, 'reload schema';
