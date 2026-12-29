-- Shoes shown under the suggested first order as optional extras: not part of its total or button.
alter table site_content add column if not exists first_order_optional_ids text[] not null default '{}';

notify pgrst, 'reload schema';
