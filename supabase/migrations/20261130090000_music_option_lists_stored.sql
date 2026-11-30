-- Music artist and genre lists were plain views: every artist or genre page
-- rebuilt them from all ~61,000 songs (about 0.85 s for artists), and at busy
-- moments that passed the 8 s statement timeout. Store them instead, with the
-- same names and columns, and rebuild them only when songs change. The music
-- scripts call refresh_roblox_music_option_lists() when they finish.
begin;

drop view if exists public.roblox_music_genres_view;
create materialized view public.roblox_music_genres_view as
with normalized as (
  select
    trim(genre) as label,
    regexp_replace(
      trim(
        regexp_replace(replace(lower(trim(genre)), '&', 'and'), '[^a-z0-9]+', ' ', 'g')
      ),
      '\s+',
      '-',
      'g'
    ) as slug
  from public.roblox_music_ids
  where genre is not null
    and trim(genre) <> ''
)
select
  slug,
  (array_agg(label order by length(label) desc, label asc))[1] as label,
  count(*)::int as item_count
from normalized
where slug <> ''
group by slug;

drop view if exists public.roblox_music_artists_view;
create materialized view public.roblox_music_artists_view as
with normalized as (
  select
    trim(artist) as label,
    regexp_replace(
      trim(
        regexp_replace(replace(lower(trim(artist)), '&', 'and'), '[^a-z0-9]+', ' ', 'g')
      ),
      '\s+',
      '-',
      'g'
    ) as slug
  from public.roblox_music_ids
  where artist is not null
    and trim(artist) <> ''
)
select
  slug,
  (array_agg(label order by length(label) desc, label asc))[1] as label,
  count(*)::int as item_count
from normalized
where slug <> ''
group by slug;

-- Unique slugs allow a concurrent refresh, which never blocks page reads.
create unique index roblox_music_genres_view_slug_key on public.roblox_music_genres_view (slug);
create index roblox_music_genres_view_label_idx on public.roblox_music_genres_view (label, slug);
create unique index roblox_music_artists_view_slug_key on public.roblox_music_artists_view (slug);
create index roblox_music_artists_view_label_idx on public.roblox_music_artists_view (label, slug);

grant select on public.roblox_music_genres_view to anon, authenticated, service_role;
grant select on public.roblox_music_artists_view to anon, authenticated, service_role;

create or replace function public.refresh_roblox_music_option_lists()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  refresh materialized view concurrently public.roblox_music_genres_view;
  refresh materialized view concurrently public.roblox_music_artists_view;
end;
$$;

revoke all on function public.refresh_roblox_music_option_lists() from public, anon, authenticated;
grant execute on function public.refresh_roblox_music_option_lists() to service_role;

commit;
