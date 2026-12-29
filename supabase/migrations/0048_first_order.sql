-- The shoes the owner suggests for a customer's first order, in the order shown at /first-order.
-- Empty hides the page's list; the bar above the logo is the existing announcement bar.
alter table site_content add column if not exists first_order_style_ids text[] not null default '{}';

notify pgrst, 'reload schema';
