begin;
set local lock_timeout = '3s';

alter table public.games
  add column initial_release_date date,
  add column release_year integer
    constraint games_release_year_check check (release_year is null or (release_year >= 1970 and release_year <= 2100)),
  add column story_order integer
    constraint games_story_order_check check (story_order is null or story_order > 0),
  add column timeline_summary text,
  add column genres_json jsonb not null default '[]'::jsonb
    constraint games_genres_array check (jsonb_typeof(genres_json) = 'array'),
  add column age_ratings_json jsonb not null default '{}'::jsonb
    constraint games_age_ratings_object check (jsonb_typeof(age_ratings_json) = 'object'),
  add column store_links_json jsonb not null default '[]'::jsonb
    constraint games_store_links_array check (jsonb_typeof(store_links_json) = 'array'),
  add column social_links_json jsonb not null default '[]'::jsonb
    constraint games_social_links_array check (jsonb_typeof(social_links_json) = 'array'),
  add column external_ids_json jsonb not null default '{}'::jsonb
    constraint games_external_ids_object check (jsonb_typeof(external_ids_json) = 'object'),
  add column pricing_model text
    constraint games_pricing_model_check check (pricing_model is null or pricing_model in ('paid', 'free_to_play', 'freemium', 'subscription')),
  add column multiplayer_json jsonb not null default '{}'::jsonb
    constraint games_multiplayer_object check (jsonb_typeof(multiplayer_json) = 'object'),
  add column playtime_json jsonb not null default '{}'::jsonb
    constraint games_playtime_object check (jsonb_typeof(playtime_json) = 'object'),
  add column system_requirements_json jsonb not null default '{}'::jsonb
    constraint games_system_requirements_object check (jsonb_typeof(system_requirements_json) = 'object');

create index games_steam_app_id_idx on public.games ((external_ids_json ->> 'steam_app_id'))
  where (external_ids_json ->> 'steam_app_id') is not null;
create index games_namespace_release_idx on public.games (namespace, initial_release_date nulls last);

alter table public.game_wiki_pages
  add column play_order_md text,
  add column faq_json jsonb not null default '[]'::jsonb
    constraint game_wiki_pages_faq_array check (jsonb_typeof(faq_json) = 'array'),
  add column timeline_entries_json jsonb not null default '[]'::jsonb
    constraint game_wiki_pages_timeline_entries_array check (jsonb_typeof(timeline_entries_json) = 'array');

create table public.game_platform_ratings (
  id uuid primary key default gen_random_uuid(),
  namespace text not null,
  game_id uuid not null,
  platform text not null check (platform in ('steam', 'igdb_critic', 'igdb_user', 'apple_app_store', 'metacritic_steam')),
  external_id text,
  score_numeric numeric(5,2) check (score_numeric is null or (score_numeric >= 0 and score_numeric <= 100)),
  score_display text,
  review_count integer check (review_count is null or review_count >= 0),
  recent_score_numeric numeric(5,2) check (recent_score_numeric is null or (recent_score_numeric >= 0 and recent_score_numeric <= 100)),
  recent_score_display text,
  recent_review_count integer check (recent_review_count is null or recent_review_count >= 0),
  source_url text,
  raw_summary_json jsonb not null default '{}'::jsonb check (jsonb_typeof(raw_summary_json) = 'object'),
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_id, platform),
  foreign key (game_id, namespace) references public.games(id, namespace) on delete cascade
);
create index game_platform_ratings_namespace_game_idx on public.game_platform_ratings (namespace, game_id);
create index game_platform_ratings_platform_fetched_idx on public.game_platform_ratings (platform, fetched_at desc);
alter table public.game_platform_ratings enable row level security;
revoke all on public.game_platform_ratings from public, anon, authenticated;
grant all on public.game_platform_ratings to service_role;
create trigger game_platform_ratings_touch before update on public.game_platform_ratings
  for each row execute function public.game_content_touch();

create view public.game_platform_ratings_view with (security_invoker = true) as
select r.*, g.slug as game_slug, g.title as game_title
from public.game_platform_ratings r
join public.games g on g.id = r.game_id
where g.is_published
  and not exists (select 1 from public.games parent where parent.id = g.parent_id and not parent.is_published);
revoke all on public.game_platform_ratings_view from public, anon, authenticated;
grant select on public.game_platform_ratings_view to service_role;

-- A replaced view can only gain columns at the end, so w.* cannot be used here:
-- it would put the new wiki columns before content_updated_at.
create or replace view public.game_wiki_pages_view with (security_invoker = true) as
select
  w.id,
  w.game_id,
  w.slug,
  w.title,
  w.seo_title,
  w.meta_description,
  w.description_md,
  w.cover_image,
  w.controls_json,
  w.tips_md,
  w.is_published,
  w.published_at,
  w.created_at,
  w.updated_at,
  w.namespace,
  w.canonical_path,
  greatest(w.updated_at, coalesce(w.published_at, w.updated_at)) as content_updated_at,
  g.title as game_title,
  g.short_title as game_short_title,
  g.installment as game_installment,
  g.content_kind as game_content_kind,
  g.parent_game_id as game_parent_game_id,
  g.kind as game_kind,
  g.parent_id,
  g.developer as game_developer,
  g.publisher as game_publisher,
  g.description_md as game_description_md,
  g.cover_image as game_cover_image,
  g.hero_image as game_hero_image,
  g.official_url as game_official_url,
  g.release_dates_json as game_release_dates_json,
  g.platforms_json as game_platforms_json,
  g.status as game_status,
  w.play_order_md,
  w.faq_json,
  w.timeline_entries_json,
  g.initial_release_date as game_initial_release_date,
  g.release_year as game_release_year,
  g.story_order as game_story_order,
  g.timeline_summary as game_timeline_summary,
  g.genres_json as game_genres_json,
  g.age_ratings_json as game_age_ratings_json,
  g.store_links_json as game_store_links_json,
  g.social_links_json as game_social_links_json,
  g.external_ids_json as game_external_ids_json,
  g.pricing_model as game_pricing_model,
  g.multiplayer_json as game_multiplayer_json,
  g.playtime_json as game_playtime_json,
  g.system_requirements_json as game_system_requirements_json
from public.game_wiki_pages w
join public.games g on g.id = w.game_id
where g.is_published
  and not exists (select 1 from public.games parent where parent.id = g.parent_id and not parent.is_published);
revoke all on public.game_wiki_pages_view from public, anon, authenticated;
grant select on public.game_wiki_pages_view to service_role;

notify pgrst, 'reload schema';
commit;
