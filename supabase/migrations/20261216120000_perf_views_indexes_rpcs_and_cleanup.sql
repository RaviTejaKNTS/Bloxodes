-- Page reads were rebuilding whole-table aggregates for one row. Same names,
-- columns, types, order and grants; only the work behind them changes.

-- 1. Codes views: the code totals came from one GROUP BY over every code, so a
-- lookup by slug built the JSON list of every page first. Aggregate per page
-- instead, on idx_codes_code_page_status_seen (code_page_id, status, last_seen_at).
create or replace view public.code_pages_view with (security_invoker = true) as
select
  cp.id,
  cp.name,
  cp.slug,
  cp.old_slugs,
  cp.roblox_link,
  cp.universe_id,
  cp.community_link,
  cp.discord_link,
  cp.twitter_link,
  cp.youtube_link,
  cp.expired_codes,
  cp.cover_image,
  cp.seo_title,
  cp.seo_description,
  cp.intro_md,
  cp.redeem_md,
  cp.find_codes_md,
  cp.troubleshoot_md,
  cp.rewards_md,
  cp.internal_links,
  cp.is_published,
  cp.re_rewritten_at,
  cp.created_at,
  cp.updated_at,
  u.genre_l1,
  u.genre_l2,
  coalesce(cs.codes, '[]'::jsonb) as codes,
  coalesce(cs.active_code_count, 0::bigint) as active_code_count,
  cs.latest_code_first_seen_at,
  greatest(coalesce(cs.latest_code_first_seen_at, cp.updated_at), cp.updated_at) as content_updated_at,
  case
    when u.universe_id is null then null::jsonb
    else jsonb_build_object(
      'universe_id', u.universe_id,
      'slug', u.slug,
      'display_name', u.display_name,
      'name', u.name,
      'creator_name', u.creator_name,
      'creator_id', u.creator_id,
      'creator_type', u.creator_type,
      'social_links', u.social_links,
      'icon_url', u.icon_url,
      'genre_l1', u.genre_l1,
      'genre_l2', u.genre_l2,
      'playing', u.playing,
      'visits', u.visits,
      'favorites', u.favorites,
      'likes', u.likes,
      'dislikes', u.dislikes,
      'age_rating', u.age_rating,
      'desktop_enabled', u.desktop_enabled,
      'mobile_enabled', u.mobile_enabled,
      'tablet_enabled', u.tablet_enabled,
      'console_enabled', u.console_enabled,
      'vr_enabled', u.vr_enabled,
      'updated_at', u.updated_at,
      'description', u.description,
      'game_description_md', u.game_description_md
    )
  end as universe,
  (
    select coalesce(jsonb_agg(rec.* order by rec.active_code_count desc, rec.updated_at desc), '[]'::jsonb)
    from (
      select
        cp2.id,
        cp2.name,
        cp2.slug,
        cp2.cover_image,
        coalesce(cs2.active_code_count, 0::bigint) as active_code_count,
        greatest(coalesce(cs2.latest_code_first_seen_at, cp2.updated_at), cp2.updated_at) as content_updated_at,
        cp2.updated_at,
        u2.genre_l1,
        u2.genre_l2
      from public.code_pages cp2
      left join lateral (
        select
          count(*) filter (where c2.status = 'active') as active_code_count,
          max(c2.first_seen_at) filter (where c2.status = 'active') as latest_code_first_seen_at
        from public.codes c2
        where c2.code_page_id = cp2.id
      ) cs2 on true
      left join public.roblox_universes u2 on u2.universe_id = cp2.universe_id
      where cp2.is_published = true
        and cp2.id <> cp.id
      order by coalesce(cs2.active_code_count, 0::bigint) desc, cp2.updated_at desc
      limit 6
    ) rec
  ) as recommended_games,
  cp.interlinking_ai_copy_md
from public.code_pages cp
left join lateral (
  select
    jsonb_agg(c.* order by c.status, c.last_seen_at desc) filter (where c.id is not null) as codes,
    count(*) filter (where c.status = 'active') as active_code_count,
    max(c.first_seen_at) filter (where c.status = 'active') as latest_code_first_seen_at
  from public.codes c
  where c.code_page_id = cp.id
) cs on true
left join public.roblox_universes u on u.universe_id = cp.universe_id;

grant select on public.code_pages_view to anon, authenticated, service_role;

create or replace view public.code_pages_index_view with (security_invoker = true) as
select
  cp.id,
  cp.slug,
  cp.name,
  cp.is_published,
  cp.cover_image,
  cp.updated_at,
  cp.created_at,
  cp.universe_id,
  cp.internal_links,
  coalesce(cs.active_code_count, 0::bigint) as active_code_count,
  cs.latest_code_first_seen_at,
  greatest(coalesce(cs.latest_code_first_seen_at, cp.updated_at), cp.updated_at) as content_updated_at,
  u.genre_l1,
  u.genre_l2
from public.code_pages cp
left join lateral (
  select
    count(*) filter (where c.status = 'active') as active_code_count,
    max(c.first_seen_at) filter (where c.status = 'active') as latest_code_first_seen_at
  from public.codes c
  where c.code_page_id = cp.id
) cs on true
left join public.roblox_universes u on u.universe_id = cp.universe_id
where cp.is_published is not null;

grant select on public.code_pages_index_view to anon, authenticated, service_role;

-- 2. Checklist view: same change, on idx_checklist_items_page (page_id).
create or replace view public.checklist_pages_view with (security_invoker = true) as
select
  cp.id,
  cp.universe_id,
  cp.slug,
  cp.title,
  cp.seo_title,
  cp.seo_description,
  cp.published_at,
  cp.is_public,
  cp.created_at,
  cp.updated_at,
  cp.description_md,
  coalesce(stats.item_count, 0::bigint) as item_count,
  coalesce(stats.leaf_item_count, 0::bigint) as leaf_item_count,
  coalesce(stats.latest_item_at, cp.updated_at) as content_updated_at,
  case
    when u.universe_id is null then null::jsonb
    else jsonb_build_object(
      'universe_id', u.universe_id,
      'slug', u.slug,
      'display_name', u.display_name,
      'name', u.name,
      'icon_url', u.icon_url,
      'thumbnail_urls', u.thumbnail_urls,
      'genre_l1', u.genre_l1,
      'genre_l2', u.genre_l2
    )
  end as universe
from public.checklist_pages cp
left join lateral (
  select
    count(*) as item_count,
    count(*) filter (where cardinality(string_to_array(ci.section_code, '.')) >= 3) as leaf_item_count,
    max(ci.updated_at) as latest_item_at
  from public.checklist_items ci
  where ci.page_id = cp.id
) stats on true
left join public.roblox_universes u on u.universe_id = cp.universe_id;

grant select on public.checklist_pages_view to anon, authenticated, service_role;

-- 3. "More from this creator" on stats pages filters by creator and sorts by players.
create index if not exists idx_stats_game_current_creator_playing
  on public.stats_game_current_index (creator_id, playing desc nulls last);

-- 4. Menu counts in one call. The filters match applyFreeItemLibraryFilters()
-- in apps/web/src/lib/db.ts, so the menu and the list always agree.
create or replace function public.get_free_roblox_items_facets(p_cutoff timestamptz)
returns table (category text, subcategory text, item_count integer)
language sql
stable
set search_path = ''
as $$
  select i.category, i.subcategory, count(*)::integer as item_count
  from public.roblox_catalog_items i
  where i.price_robux = 0
    and i.is_deleted = false
    and i.is_for_sale = true
    and i.has_resellers = false
    and i.lowest_resale_price_robux = 0
    and i.free_claimability = 'direct'
    and i.free_verification_source = 'roblox'
    and i.free_verified_at >= p_cutoff
    and i.name is not null
    and i.category is not null
    and i.subcategory is not null
    and i.favorite_count is not null
  group by i.category, i.subcategory
  order by count(*) desc, i.category asc, i.subcategory asc;
$$;

revoke all on function public.get_free_roblox_items_facets(timestamptz) from public, anon, authenticated;
grant execute on function public.get_free_roblox_items_facets(timestamptz) to service_role;

-- count(distinct) keeps each total equal to a "categories contains slug" count,
-- even if an array repeats a slug.
create or replace function public.get_roblox_decal_category_counts()
returns table (slug text, item_count integer)
language sql
stable
set search_path = ''
as $$
  select cat.slug, count(distinct d.asset_id)::integer as item_count
  from public.roblox_decal_ids d
  cross join lateral unnest(d.categories) as cat(slug)
  where d.status = 'active'
    and d.thumbnail_state = 'Completed'
    and d.thumbnail_url is not null
    and d.thumbnail_url not ilike '%/UnknownImage/%'
    and d.categories is not null
  group by cat.slug
  order by count(distinct d.asset_id) desc, cat.slug asc;
$$;

revoke all on function public.get_roblox_decal_category_counts() from public, anon, authenticated;
grant execute on function public.get_roblox_decal_category_counts() to service_role;

-- 5. Platform totals scanned every tracked game on each read. Store the one row.
create table if not exists public.stats_platform_current_summary (
  id smallint primary key default 1 check (id = 1),
  live_players bigint not null default 0,
  total_visits bigint not null default 0,
  fresh_games integer not null default 0,
  last_updated_at timestamptz,
  refreshed_at timestamptz not null default now()
);

alter table public.stats_platform_current_summary enable row level security;
revoke all on table public.stats_platform_current_summary from public, anon, authenticated;
grant all on table public.stats_platform_current_summary to service_role;

create or replace function public.refresh_stats_platform_current_summary()
returns void
language plpgsql
security definer
set search_path = ''
set statement_timeout = '60s'
as $$
begin
  -- The index rebuild keeps its new row locked until it commits. Let the
  -- five-minute job skip that moment instead of waiting on the lock.
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('refresh_stats_platform_current_summary', 0)) then
    return;
  end if;

  insert into public.stats_platform_current_summary as summary (
    id, live_players, total_visits, fresh_games, last_updated_at, refreshed_at
  )
  select
    1,
    coalesce(sum(u.playing) filter (
      where u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    ), 0)::bigint,
    coalesce(sum(u.visits), 0)::bigint,
    count(*) filter (
      where u.playing is not null
        and u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    )::integer,
    max(u.last_playing_refreshed_at) filter (
      where u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    ),
    pg_catalog.now()
  from public.roblox_universes u
  where u.slug is not null
  on conflict (id) do update set
    live_players = excluded.live_players,
    total_visits = excluded.total_visits,
    fresh_games = excluded.fresh_games,
    last_updated_at = excluded.last_updated_at,
    refreshed_at = excluded.refreshed_at;
end;
$$;

revoke all on function public.refresh_stats_platform_current_summary() from public, anon, authenticated;
grant execute on function public.refresh_stats_platform_current_summary() to service_role;

-- Unchanged apart from the summary refresh. CREATE OR REPLACE drops settings it
-- does not repeat, so the 420 s limit from 20261201150000 is stated here.
create or replace function public.refresh_stats_current_indexes_serialized()
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '420s'
as $$
declare
  game_result jsonb := '{}'::jsonb;
  creator_result jsonb := '{}'::jsonb;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('refresh_stats_current_indexes', 0)) then
    return jsonb_build_object('skipped', true, 'reason', 'lock_busy');
  end if;

  game_result := public.refresh_stats_current_indexes();
  perform public.refresh_stats_platform_current_summary();
  creator_result := public.refresh_stats_creator_current_index();

  return coalesce(game_result, '{}'::jsonb)
    || coalesce(creator_result, '{}'::jsonb)
    || jsonb_build_object('skipped', false);
end;
$$;

revoke all on function public.refresh_stats_current_indexes_serialized() from public, anon, authenticated;
grant execute on function public.refresh_stats_current_indexes_serialized() to service_role;

-- Reads the stored row; counts live if the refresh jobs have been down for six hours.
create or replace function public.get_stats_platform_current_summary()
returns table (
  live_players bigint,
  total_visits bigint,
  fresh_games integer,
  last_updated_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
begin
  return query
  select s.live_players, s.total_visits, s.fresh_games, s.last_updated_at
  from public.stats_platform_current_summary s
  where s.id = 1
    and s.refreshed_at >= pg_catalog.now() - interval '6 hours';
  if found then
    return;
  end if;

  return query
  select
    coalesce(sum(u.playing) filter (
      where u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    ), 0)::bigint,
    coalesce(sum(u.visits), 0)::bigint,
    count(*) filter (
      where u.playing is not null
        and u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    )::integer,
    max(u.last_playing_refreshed_at) filter (
      where u.last_playing_refreshed_at >= pg_catalog.now() - interval '24 hours'
    )
  from public.roblox_universes u
  where u.slug is not null;
end;
$$;

revoke all on function public.get_stats_platform_current_summary() from public, anon, authenticated;
grant execute on function public.get_stats_platform_current_summary() to service_role;

select public.refresh_stats_platform_current_summary();

-- 6. Leftovers of retired generators. No code, view, function or foreign key uses them.
drop table if exists public.game_generation_queue;
drop table if exists public.article_generation_artifacts;

notify pgrst, 'reload schema';
