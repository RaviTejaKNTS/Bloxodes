-- Music artist and genre slugs deleted accented letters ("Dodô Diplomata" ->
-- "dod-diplomata"), while the song cards built links that folded them
-- ("dodo-diplomata"), so those links 404ed. Build the slug once, the same way
-- as apps/web/src/lib/music-option-slug.ts, and rebuild both stored lists with
-- the same names, columns, indexes and grants. "&" still becomes "and" and
-- plain ASCII names keep their current slugs.
--
-- Steps: NFKD and drop combining marks, fold the Latin letters NFKD leaves
-- whole (ø, ı, ł, đ, ð, ħ, ß, æ, œ, þ), lowercase, "&" -> "and", then every
-- run of other characters becomes one "-".
begin;

create or replace function private.roblox_music_option_slug(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select replace(
    trim(
      regexp_replace(
        replace(
          lower(
            replace(replace(replace(replace(replace(replace(replace(replace(
              translate(
                regexp_replace(
                  normalize(trim(value), NFKD),
                  '[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]',
                  '',
                  'g'
                ),
                'ıøØłŁđĐðÐħĦ',
                'ioOlLdDdDhH'
              ),
              'ß', 'ss'), 'ẞ', 'SS'), 'æ', 'ae'), 'Æ', 'AE'), 'œ', 'oe'), 'Œ', 'OE'), 'þ', 'th'), 'Þ', 'TH')
          ),
          '&',
          'and'
        ),
        '[^a-z0-9]+',
        ' ',
        'g'
      )
    ),
    ' ',
    '-'
  )
$$;

revoke all on function private.roblox_music_option_slug(text) from public;
grant execute on function private.roblox_music_option_slug(text) to anon, authenticated, service_role;

create index if not exists roblox_music_ids_artist_slug_idx
  on public.roblox_music_ids (private.roblox_music_option_slug(artist))
  where artist is not null and trim(artist) <> '';

create index if not exists roblox_music_ids_genre_slug_idx
  on public.roblox_music_ids (private.roblox_music_option_slug(genre))
  where genre is not null and trim(genre) <> '';

-- Expose folded artist and genre slugs on the ranked view so artist/genre pages
-- match every spelling that merges into the same slug (e.g. "Straße" and "Strasse").
create or replace view public.roblox_music_ids_ranked_view
with (security_invoker = true) as
select
  rm.*,
  case
    when rm.duration_seconds is null or rm.duration_seconds <= 0 then 999
    when rm.duration_seconds between 90 and 300 then 0
    when rm.duration_seconds < 90 then ceil((90 - rm.duration_seconds)::numeric / 30)::int
    else ceil((rm.duration_seconds - 300)::numeric / 30)::int
  end as duration_bucket,
  private.roblox_music_option_slug(rm.artist) as artist_slug,
  private.roblox_music_option_slug(rm.genre) as genre_slug
from public.roblox_music_ids rm;

drop materialized view if exists public.roblox_music_genres_view;
create materialized view public.roblox_music_genres_view as
with normalized as (
  select
    trim(genre) as label,
    private.roblox_music_option_slug(genre) as slug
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

drop materialized view if exists public.roblox_music_artists_view;
create materialized view public.roblox_music_artists_view as
with normalized as (
  select
    trim(artist) as label,
    private.roblox_music_option_slug(artist) as slug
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

-- Same body as before. Recreated so the stored lists and their refresh ship together.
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
