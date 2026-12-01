-- PostgREST applies a called function's own statement_timeout to the whole
-- request, so these settings replace the 8 s authenticator limit for the two
-- stats jobs that call them as service_role.
--
-- The 00:02 daily rollup had no limit of its own, so its single full pass hit
-- the 8 s limit every night and the job fell back to universe chunks.
ALTER FUNCTION public.rollup_roblox_universe_stats_daily(date, boolean, bigint[])
  SET statement_timeout = '180s';

-- The hourly current-index rebuild averages about 156 s and failed 9 of 168
-- runs in the week to 2026-12-01 at its 240 s limit. Kong's REST route waits
-- 600 s for PostgREST, so 420 s stays inside it.
ALTER FUNCTION public.refresh_stats_current_indexes_serialized()
  SET statement_timeout = '420s';
