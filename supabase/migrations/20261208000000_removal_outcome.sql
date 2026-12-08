-- «Entfernen» (Figma «10 · Entfernen»): third outcome «Verschenkt» and the optional «Warum?» reason.
-- The reason is only kept for thrown-away products.

-- products_status_check is the name Postgres gave the inline check on «status» in
-- 20261126000000_initial_schema.sql (auto-named <table>_<column>_check); this replaces it.
alter table public.products drop constraint products_status_check;
alter table public.products
  add constraint products_status_check check (status in ('inStock', 'eaten', 'discarded', 'givenAway'));

alter table public.products
  add column discard_reason text
    check (discard_reason in ('expired', 'spoiledEarly', 'boughtTooMuch', 'dislike')),
  add constraint products_discard_reason_only_when_discarded
    check (discard_reason is null or status = 'discarded');
