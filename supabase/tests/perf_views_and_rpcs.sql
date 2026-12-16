\set ON_ERROR_STOP on

-- GitHub-only. The harness keeps the previous definitions as old_*; everything rolls back.
begin;

-- Names, types, order, security_invoker and reader grants of the three views.
do $$
declare
  view_name text;
  old_columns text;
  new_columns text;
begin
  foreach view_name in array array['code_pages_view', 'code_pages_index_view', 'checklist_pages_view'] loop
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into old_columns
    from pg_attribute where attrelid = format('public.old_%s', view_name)::regclass and attnum > 0;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into new_columns
    from pg_attribute where attrelid = format('public.%s', view_name)::regclass and attnum > 0;
    if old_columns is distinct from new_columns then
      raise exception '% columns changed: % -> %', view_name, old_columns, new_columns;
    end if;
    if not exists (
      select 1 from pg_class
      where oid = format('public.%s', view_name)::regclass and 'security_invoker=true' = any(reloptions)
    ) then
      raise exception '% lost security_invoker', view_name;
    end if;
    if not has_table_privilege('anon', format('public.%s', view_name), 'select')
      or not has_table_privilege('authenticated', format('public.%s', view_name), 'select')
      or not has_table_privilege('service_role', format('public.%s', view_name), 'select') then
      raise exception '% lost a select grant', view_name;
    end if;
  end loop;

  if to_regclass('public.idx_stats_game_current_creator_playing') is null then
    raise exception 'The creator index is missing';
  end if;
  if to_regclass('public.game_generation_queue') is not null
    or to_regclass('public.article_generation_artifacts') is not null then
    raise exception 'A dead table is still there';
  end if;
end;
$$;

insert into public.roblox_universes
  (universe_id, root_place_id, name, display_name, slug, genre_l1, genre_l2, playing, visits, last_playing_refreshed_at)
values
  (1, 11, 'One', 'Game One', 'one', 'Adventure', 'Exploration', 100, 1000, now() - interval '1 hour'),
  (2, 12, 'Two', null, 'two', null, null, null, 500, now() - interval '30 minutes'),
  (3, 13, 'Three', null, 'three', 'Horror', null, 70, 250, now() - interval '25 hours'),
  (4, 14, 'Four', null, null, null, null, 999, 9999, now());

-- Pages with mixed codes, only expired/check codes, no codes, no game, and one draft.
insert into public.code_pages (id, name, slug, universe_id, is_published, updated_at)
select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Page ' || n, 'page-' || n,
  case when n <= 3 then n end, n <> 9, now() - make_interval(days => n)
from generate_series(1, 9) n;

insert into public.codes (code_page_id, code, status, first_seen_at, last_seen_at)
select ('00000000-0000-4000-8000-' || lpad(page::text, 12, '0'))::uuid, 'CODE' || n, status,
  now() - make_interval(hours => age), now() - make_interval(mins => n)
from (values
  (1, 1, 'active', 2), (1, 2, 'active', 400), (1, 3, 'expired', 1),
  (2, 4, 'expired', 1), (2, 5, 'check', 1),
  (4, 6, 'active', 5), (4, 7, 'active', 6), (4, 8, 'active', 7),
  (5, 9, 'active', 900),
  (9, 10, 'active', 1)
) as seed(page, n, status, age);

insert into public.checklist_pages (id, universe_id, slug, title, updated_at)
values
  ('00000000-0000-4000-8000-000000000101', 1, 'one', 'One checklist', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000102', 2, 'two', 'Empty checklist', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000103', 99, 'orphan', 'No game row', now() - interval '3 days');

insert into public.checklist_items (page_id, section_code, title, updated_at)
values
  ('00000000-0000-4000-8000-000000000101', '1', 'Section', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000101', '1.1', 'Group', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000101', '1.1.1', 'Task', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000101', '1.1.2', 'Task', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000103', '1.1.1', 'Task', now() - interval '9 days');

do $$
declare
  view_name text;
  difference jsonb;
  page record;
begin
  foreach view_name in array array['code_pages_view', 'code_pages_index_view', 'checklist_pages_view'] loop
    execute format(
      'select jsonb_agg(to_jsonb(diff)) from (
        (table public.old_%1$s except all table public.%1$s) union all (table public.%1$s except all table public.old_%1$s)
      ) diff', view_name
    ) into difference;
    if difference is not null then
      raise exception '% rows changed: %', view_name, difference;
    end if;
  end loop;

  -- Absolute values too, so a shared mistake in both definitions still fails.
  select * into strict page from public.code_pages_view where slug = 'page-1';
  if page.active_code_count <> 2
    or jsonb_array_length(page.codes) <> 3
    or page.codes -> 0 ->> 'code' <> 'CODE1'
    or page.latest_code_first_seen_at <> now() - interval '2 hours'
    or page.content_updated_at <> now() - interval '2 hours'
    or page.universe ->> 'name' <> 'One'
    or jsonb_array_length(page.recommended_games) <> 6
    or page.recommended_games -> 0 ->> 'slug' <> 'page-4'
    or page.recommended_games -> 1 ->> 'slug' <> 'page-5'
    or page.recommended_games @> '[{"slug":"page-9"}]' then
    raise exception 'Wrong code_pages_view row: %', to_jsonb(page);
  end if;
  select * into strict page from public.code_pages_view where slug = 'page-6';
  if page.active_code_count <> 0 or page.codes <> '[]'::jsonb or page.universe is not null
    or page.latest_code_first_seen_at is not null or page.content_updated_at <> page.updated_at then
    raise exception 'Wrong row for a page without codes: %', to_jsonb(page);
  end if;

  select * into strict page from public.checklist_pages_view where slug = 'one';
  if page.item_count <> 4 or page.leaf_item_count <> 2 or page.content_updated_at <> now() - interval '1 day' then
    raise exception 'Wrong checklist_pages_view row: %', to_jsonb(page);
  end if;
  select * into strict page from public.checklist_pages_view where slug = 'two';
  if page.item_count <> 0 or page.leaf_item_count <> 0 or page.content_updated_at <> page.updated_at then
    raise exception 'Wrong row for an empty checklist: %', to_jsonb(page);
  end if;
end;
$$;

-- Free items: 1-5 are eligible, and each of 11-22 breaks one filter.
insert into public.roblox_catalog_items (
  asset_id, roblox_item_id, catalog_item_key, name, category, subcategory, price_robux, is_for_sale,
  has_resellers, lowest_resale_price_robux, free_claimability, free_verification_source, free_verified_at, favorite_count
)
select n, n, 'asset:' || n, 'Item ' || n,
  case when n in (4, 5) then 'Clothing' else 'Accessories' end,
  case n when 3 then 'Hair' when 4 then 'Shirts' when 5 then 'Shirts' else 'Hat' end,
  0, true, false, 0, 'direct', 'roblox', now() - interval '72 hours', 10
from generate_series(1, 22) n
where n <= 5 or n >= 11;

update public.roblox_catalog_items set price_robux = 5 where asset_id = 11;
update public.roblox_catalog_items set is_deleted = true where asset_id = 12;
update public.roblox_catalog_items set is_for_sale = false where asset_id = 13;
update public.roblox_catalog_items set has_resellers = true where asset_id = 14;
update public.roblox_catalog_items set lowest_resale_price_robux = null where asset_id = 15;
update public.roblox_catalog_items set free_claimability = 'experience' where asset_id = 16;
update public.roblox_catalog_items set free_verification_source = 'other' where asset_id = 17;
update public.roblox_catalog_items set free_verified_at = now() - interval '72 hours 1 second' where asset_id = 18;
update public.roblox_catalog_items set name = null where asset_id = 19;
update public.roblox_catalog_items set category = null where asset_id = 20;
update public.roblox_catalog_items set subcategory = null where asset_id = 21;
update public.roblox_catalog_items set favorite_count = null where asset_id = 22;

-- Decals: a repeated slug counts once, and hidden rows never count.
insert into public.roblox_decal_ids (asset_id, name, status, thumbnail_state, thumbnail_url, categories)
values
  (1, 'A', 'active', 'Completed', 'https://example.com/1.png', array['memes', 'memes', 'anime']),
  (2, 'B', 'active', 'Completed', 'https://example.com/2.png', array['memes']),
  (3, 'C', 'active', 'Completed', 'https://example.com/3.png', array['faces']),
  (4, 'D', 'active', 'Completed', 'https://example.com/4.png', array[]::text[]),
  (5, 'E', 'inactive', 'Completed', 'https://example.com/5.png', array['memes']),
  (6, 'F', 'active', 'Pending', 'https://example.com/6.png', array['memes']),
  (7, 'G', 'active', 'Completed', null, array['memes']),
  (8, 'H', 'active', 'Completed', 'https://example.com/unknownimage/8.png', array['memes']);

do $$
declare
  facets text;
  decals text;
begin
  select string_agg(concat_ws('/', category, subcategory, item_count), ',' order by ord) into facets
  from public.get_free_roblox_items_facets(now() - interval '72 hours')
    with ordinality as f(category, subcategory, item_count, ord);
  if facets is distinct from 'Accessories/Hat/2,Clothing/Shirts/2,Accessories/Hair/1' then
    raise exception 'Wrong free item facets: %', facets;
  end if;

  select string_agg(slug || '/' || item_count, ',' order by ord) into decals
  from public.get_roblox_decal_category_counts() with ordinality as d(slug, item_count, ord);
  if decals is distinct from 'memes/2,anime/1,faces/1' then
    raise exception 'Wrong decal category counts: %', decals;
  end if;
  -- The count the page used before: one "categories contains slug" query per category.
  if exists (
    select 1 from public.get_roblox_decal_category_counts() c
    where c.item_count <> (
      select count(*) from public.roblox_decal_ids d
      where d.status = 'active' and d.thumbnail_state = 'Completed' and d.thumbnail_url is not null
        and d.thumbnail_url not ilike '%/UnknownImage/%' and d.categories @> array[c.slug]
    )
  ) then
    raise exception 'Decal counts differ from the contains filter';
  end if;
end;
$$;

-- Platform totals: stored row first, live count when it is missing or over six hours old.
do $$
declare
  totals record;
  live record;
  result jsonb;
  settings text[];
begin
  -- The migration filled the row while the tables were empty. It is still fresh.
  select * into strict totals from public.get_stats_platform_current_summary();
  if totals.live_players <> 0 or totals.total_visits <> 0 or totals.fresh_games <> 0 or totals.last_updated_at is not null then
    raise exception 'A fresh stored row was not used: %', to_jsonb(totals);
  end if;

  select * into strict live from public.old_get_stats_platform_current_summary();
  if live.live_players <> 100 or live.total_visits <> 1750 or live.fresh_games <> 1
    or live.last_updated_at <> now() - interval '30 minutes' then
    raise exception 'Wrong live totals: %', to_jsonb(live);
  end if;

  perform public.refresh_stats_platform_current_summary();
  select * into strict totals from public.get_stats_platform_current_summary();
  if totals is distinct from live then
    raise exception 'Refreshed totals differ from the live count: %', to_jsonb(totals);
  end if;

  update public.roblox_universes set visits = 2000 where universe_id = 1;
  update public.stats_platform_current_summary set refreshed_at = now() - interval '6 hours';
  select * into strict totals from public.get_stats_platform_current_summary();
  if totals.total_visits <> 1750 then
    raise exception 'A six-hour-old row should still be used: %', to_jsonb(totals);
  end if;
  update public.stats_platform_current_summary set refreshed_at = now() - interval '6 hours 1 second';
  select * into strict totals from public.get_stats_platform_current_summary();
  if totals.total_visits <> 2750 or totals.live_players <> 100 then
    raise exception 'A stale row did not fall back to the live count: %', to_jsonb(totals);
  end if;

  -- The hourly index rebuild refreshes the row and still reports both results.
  result := public.refresh_stats_current_indexes_serialized();
  if result is distinct from '{"games": 4, "creators": 2, "skipped": false}'::jsonb then
    raise exception 'The index rebuild result changed: %', result;
  end if;
  if not exists (
    select 1 from public.stats_platform_current_summary where id = 1 and total_visits = 2750 and refreshed_at = now()
  ) then
    raise exception 'The index rebuild did not refresh the platform totals';
  end if;

  delete from public.stats_platform_current_summary;
  select * into strict totals from public.get_stats_platform_current_summary();
  if totals.total_visits <> 2750 then
    raise exception 'A missing row did not fall back to the live count: %', to_jsonb(totals);
  end if;

  begin
    insert into public.stats_platform_current_summary (id) values (2);
    raise exception 'A second summary row was accepted';
  exception when check_violation then null;
  end;

  select proconfig into settings from pg_proc
  where oid = 'public.refresh_stats_current_indexes_serialized()'::regprocedure and prosecdef;
  if settings is null or not settings @> array['statement_timeout=420s', 'search_path=""'] then
    raise exception 'The index rebuild lost its settings: %', settings;
  end if;
end;
$$;

-- Everything new or replaced stays service-only.
do $$
declare
  signature text;
begin
  foreach signature in array array[
    'public.get_free_roblox_items_facets(timestamptz)',
    'public.get_roblox_decal_category_counts()',
    'public.refresh_stats_platform_current_summary()',
    'public.refresh_stats_current_indexes_serialized()',
    'public.get_stats_platform_current_summary()'
  ] loop
    if has_function_privilege('anon', signature, 'execute')
      or has_function_privilege('authenticated', signature, 'execute')
      or not has_function_privilege('service_role', signature, 'execute') then
      raise exception '% is not service-only', signature;
    end if;
    if not exists (
      select 1 from pg_proc where oid = signature::regprocedure and 'search_path=""' = any(proconfig)
    ) then
      raise exception '% has no fixed search_path', signature;
    end if;
  end loop;

  if has_table_privilege('anon', 'public.stats_platform_current_summary', 'select')
    or has_table_privilege('authenticated', 'public.stats_platform_current_summary', 'select')
    or not has_table_privilege('service_role', 'public.stats_platform_current_summary', 'select')
    or not (select relrowsecurity from pg_class where oid = 'public.stats_platform_current_summary'::regclass) then
    raise exception 'The summary table is not service-only';
  end if;
end;
$$;

rollback;
