-- Drop five stats indexes (about 19.4 GiB) that production does not need.
-- Plain DROP INDEX on purpose: the release runs migrations in a transaction,
-- where CONCURRENTLY is not allowed.

-- 17 GB. roblox_universe_rank_snapshots_hourly_pkey covers the same columns
-- (universe_id, rank_type, hour_start) and can be scanned backwards for
-- newest-first reads.
drop index if exists public.idx_roblox_rank_hourly_universe_type_hour_v2;

-- 967 MB. roblox_universe_stats_hourly_pkey covers the same columns
-- (universe_id, hour_start).
drop index if exists public.idx_roblox_universe_stats_hourly_universe_hour;

-- 652 MB. roblox_universe_stats_daily_universe_id_stat_date_key covers the same
-- columns (universe_id, stat_date).
drop index if exists public.idx_roblox_universe_stats_daily;

-- 418 MB each. Never used in production: idx_scan = 0 since statistics began.
drop index if exists public.idx_roblox_universe_stats_hourly_peak_playing;
drop index if exists public.idx_roblox_universe_stats_hourly_playing;
