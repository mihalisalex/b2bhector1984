-- Private shop selections (a page of shoes the owner picked for one customer) and where the
-- shoe sits in each product photo. Additive only.

-- Vertical centre of the shoe, as a percentage of the photo's height. Null = unknown, or a
-- photo that fills its frame; those are shown centred.
alter table style_images add column if not exists focus_y smallint check (focus_y between 0 and 100);

-- `id` is the secret in the link (/selection/<id>). The page shows prices only to the account
-- it was made for, so a forwarded link never reveals them.
create table if not exists selections (
  id text primary key,
  account_id text not null references accounts(id) on delete cascade,
  note text not null default '',
  style_ids text[] not null,
  last_opened_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists selections_account_id_idx on selections (account_id);
alter table selections enable row level security;
-- No policies: only the server reads and writes it, with the service-role key.
revoke all on selections from anon, authenticated;
grant select, insert, update, delete on selections to service_role;

notify pgrst, 'reload schema';
