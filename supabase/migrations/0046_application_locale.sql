-- The language of the site an application was sent from (or an invitation was written in), so
-- the approval email and its activation link go to the shop in that language and on its domain.
-- Null for older applications: the country decides (see localeForApplication). Additive only.
alter table applications add column if not exists locale text check (locale in ('en', 'de', 'fr', 'el'));

notify pgrst, 'reload schema';
