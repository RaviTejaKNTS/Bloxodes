# Stats

Last verified: 2026-12-16

Live Roblox game stats at `/stats` (players, visits, ranks, risers, genres, creators) and the monthly Roblox reports. Metric meanings and chart rules are in [stats metrics](stats-metrics.md).

## Universe stats

```text
discovery -> roblox_universes
tiers -> NEW / HOT / WARM / COLD refresh
latest values + hourly samples -> daily rollups
rank snapshots -> current read indexes
/stats pages and APIs -> revalidation -> Cloudflare
```

| Job | Where | Schedule (UTC) |
| --- | --- | --- |
| HOT refresh | Northflank `stats-hot-hourly` | :12 hourly |
| NEW refresh | VPS | :07 every 2 hours |
| Priority discovery | VPS | :22 hourly |
| WARM refresh | VPS | :32 every 6 hours |
| COLD refresh, then current index rebuild | VPS | :47 hourly |
| Hourly playing ranks | VPS | :30 hourly |
| Strict audit | VPS | :10 every 6 hours |
| Daily rollup, hourly prune, audit | VPS | 00:02 |
| Platform hourly summary | VPS | every 5 minutes |
| Platform daily and visit-share summaries | VPS | 01:05 |
| Worker ledger reconcile | VPS | 00:10 |
| Game passes (wiki hubs and top 100 HOT) | VPS | 03:18 daily |
| Badges (wiki hubs and top 100 HOT) | VPS | 03:38 daily |

Daily rank writes are deliberately not scheduled. Commands are `stats:refresh:new|hot|warm|cold` (`update-universe-hourly-stats.ts`), `discover:universes:priority`, `stats:rank:hourly`, `stats:index:refresh`, `stats:rollup-daily`, `stats:platform:refresh`, `stats:prune-hourly` and `stats:audit`. Every run is recorded in `stats_job_runs`.

WARM runs every 6 hours, and a successful sample schedules the next one 12 hours later. That due time lands just after a cron run starts, so `claim_roblox_universe_stats_rows` also claims healthy WARM rows (0 attempts, no error, not unavailable) that are due within the next hour. Without that, WARM games refreshed about every 18 hours.

HOT has the same gap on a smaller scale. It runs every hour and a successful sample schedules the next one an hour later, so rows sampled during a run come due just after the next run starts. The same claim therefore also takes healthy HOT rows due within the next 15 minutes. Without that, HOT games refreshed about every 2 hours and about 4,000 of them showed as overdue every other hour. A run that lasted more than 45 minutes could claim rows it sampled earlier in the same run, because they'd be back inside the window. HOT runs take about 5 minutes (9.1 at most across 500 runs from Oct 13 to Nov 4, 2026), and the job has no run deadline of its own.

Retries, leases and the 500-row claim cap are unchanged for both, and NEW and COLD claim only rows that are due now.

**Placeholder names:** Roblox sometimes briefly answers a game lookup with a placeholder (id 0, name `[TITLE UNAVAILABLE]`, root place 0). Every universe writer skips that answer and keeps the stored name and slug. Each COLD run first re-fetches up to 100 rows still named `[TITLE UNAVAILABLE]` (or slugged `title-unavailable`) and writes the real name and slug. That repair is best effort: if it fails, the COLD refresh carries on.

**Run status:** games Roblox no longer returns are normal removals. They're retried, then moved to COLD, and counted in `missing_rows` in the run's metadata, not in `rows_failed`. So a few missing rows leave a run `success`, even if they're all it claimed. Rows with 2 or more failed attempts since their last success are known missing (`known_missing_rows`), such as COLD games on their weekly retry, and never count against the run. At 30 or more other missing rows that are over 10% of the run, it looks like a bad Roblox response rather than removals, so the run is treated as failed work. `partial` means real failures while other rows succeeded, and `failed` means nothing succeeded. The item refresh job follows the same rule.

**Tables:** `roblox_universes`, `roblox_universe_stats_hourly` / `_daily`, `roblox_universe_rank_snapshots*`, `roblox_platform_stats_hourly` / `_daily`, `stats_platform_current_summary`, `stats_visit_share_summaries`, `stats_game_current_index` (101,029 games on 2026-10-19), genre, creator and riser indexes, `roblox_universe_update_events`. The hourly and update-event rows store parsed values only: `roblox_universe_stats_hourly.snapshot`, `roblox_universe_update_events.raw_game_json` and `roblox_catalog_item_stats_hourly.raw_snapshot_json` are always written as `{}`; the latest raw item replies stay on `roblox_catalog_items`.

**Single-game import:** `enrich-roblox-universes.ts` also exports `previewRobloxUniverse` (fetch and map, no write) and `importRobloxUniverse`, which `content:publish` uses to add one missing `roblox_universes` row before publishing a wiki. Both reuse the enrichment fetcher and mapper; the import never overwrites an existing row.

**Reads:** `apps/web/src/lib/stats.ts`. Public pages hide player values older than 24 hours, so a fresh index alone doesn't mean fresh data. A games-list page past the last row (PostgREST `PGRST103`) is an empty page with the real total, not an error; `/stats/games` returns 404 for it. Cloudflare keeps each `/stats/games` URL for 5 minutes ([caching](../infrastructure/cloudflare.md#caching)), so the list can be up to 5 minutes behind the database. `/stats/items` and each item page (`/stats/items/<assetId>`) work the same way. Each game page (`/stats/games/<slug>`) is cached for 1 hour (`revalidate = 3600`, made cacheable by an empty `generateStaticParams`), so its numbers are usually up to an hour old. After the hour Next serves the stored page while it builds a new one, and keeps the stored page if that build fails. Old and renamed game slugs get a permanent redirect (308) from `apps/web/src/proxy.ts` (cached per slug in memory for 15 minutes via `apps/web/src/lib/stats-game-slug.ts`), never from the cached ISR page, because Next 16.2 caches page redirects with a doubled and later missing `Location` header. 404s and relative times such as "Updated 1m ago" are stored with the page.

**Platform charts:** the live platform totals (`get_stats_platform_current_summary`) read the single precomputed row in `stats_platform_current_summary`, refreshed every 5 minutes by `stats:platform:refresh` and on each hourly `refresh_stats_current_indexes_serialized` rebuild, falling back to a live aggregate over `roblox_universes` only if the row is missing or more than 6 hours old. The platform player chart reads `roblox_platform_stats_hourly` / `_daily`. The every-5-minute job refreshes the last 3 hours of the hourly summary, so the 24-hour chart is a few minutes old; the 01:05 job also refreshes the last 2 days of the daily summary. Only the 24-hour view may fall back to the live `get_stats_platform_ccu_trend` call, and only when the stored summary has no rows. The visit-share chart calls `get_stats_visit_share_chart`, which reads the stored result for the standard 1d, 7d, 14d, 30d and 90d windows from `stats_visit_share_summaries`. The 01:05 job builds them: it reads every universe in batches of 250, ranks each window over every tracked game, and replaces all five windows for today and tomorrow in one transaction (`npm run stats:platform:refresh -- --visit-share-only` rebuilds them alone). Names, slugs and icons come from `roblox_universes` at read time. Other bucket sizes or past windows use the original live calculation. A missing current summary raises `55000`, so the web keeps its last good result. Daily rows that change after 01:05 show up after the next run. There is no smaller-population fallback. Both charts keep one result per range in the web process for 5 minutes (`stats-chart-cache.ts`), share one query between concurrent requests, and keep serving the last good result when a refresh fails. With no good result yet, the panel says the chart didn't load and the browser retries once.

## Game passes and badges

The Game Passes section on wiki hubs (and the mobile API) and the stats game page read `roblox_universe_gamepasses`; the stats game page's badge card reads `roblox_universe_badges`. The NEW/HOT/WARM/COLD tiers don't touch either table.

- **Scope:** both daily jobs cover every published wiki hub's universe first, then the top 100 HOT universes by current players (`scripts/universes/attachment-refresh-scope.ts`). The wiki list isn't capped; when it uses the budget, HOT universes are deferred and listed in the ledger.
- **Game passes (03:18 UTC):** `refresh:wiki-game-passes -- --include-hot` (`npm run refresh:stats-game-passes` is the same). Without the flag it covers wiki hubs only. It reads the full pass list (`passView=Full`, which includes prices) and fetches icons 100 at a time.
- **Badges (03:38 UTC):** `refresh:stats-badges` (`scripts/universes/refresh-stats-badges.ts`) reads up to ten 100-row badge pages per universe, stores Roblox's raw `winRatePercentage` in `rarity_percent` (a fraction, so 0.066 shows as 6.6%) and sets `stats_updated_at`. It fetches no icons and keeps stored icon fields. Missing fields never overwrite stored values.
- **Light on purpose:** one Roblox request start per second, two universes at a time, 15-second attempts, at most 3 attempts per request, an 8-minute run deadline and at most 400 request starts per run, retries included. Work left at the deadline or cap is recorded as deferred, not retried.
- **Safe writes:** upsert by ID, then remove rows Roblox no longer lists, only after a complete successful fetch for that universe. A failed or partial fetch keeps the stored rows. An unchanged pass icon keeps its stored URL when Roblox hasn't finished the new thumbnail; price and sale status still update.
- **Ledger:** passes write `wiki_game_passes_refresh` rows and badges write `stats_badges_refresh` rows in `stats_job_runs`, with scope, counts, request use and deferred IDs. A partial run exits nonzero. Both queue `stats:games` revalidation after any successful write; pass writes also trigger wiki revalidation.
- **Pages:** wiki hubs show only on-sale passes, with their price, and hide the section when none are on sale. Remote icons (passes, badges, developer and stats game icons) swap to a neutral placeholder when the image fails, including before hydration.
- **Related games:** developer games and stats "similar games" need at least 1 current player or 100,000 visits, so dead places stay out.
- **Deep enrichment** (`enrich:universes:deep`) uses the same pass refresh. A failed stage (passes, badges, servers, social links, groups) no longer stops the others; the run fails once at the end, and `last_deep_enriched_at` moves only for universes whose stages all succeeded. Its badge rows have no `stats_updated_at`, so the stats badge card ignores them.

## Stats page sections

`apps/web/src/lib/stats-insights.ts` holds the pure calculations; `StatsInsightCards.tsx` and `StatsInsightCharts.tsx` render them. Metric rules are in [stats metrics](stats-metrics.md#page-sections).

- **Game page**, after the main chart: Players by month at full width; after rank history: How updates did and Votes per day; then Estimated session length and the genre scatter; then Badge rarity and Game pass prices. Paired cards sit two to a row from `md` up and stack on phones.
- **`/stats`:** Biggest moves this week after Fastest risers; Players by day (13-week calendar) after the Platform CCU trend.
- **`/stats/games` titles:** the default view is "Most Popular Roblox Games Right Now (Live Player Counts)" with the H1 "Most Popular Roblox Games Right Now"; genre views use "Most Popular <genre> Right Now" and other sorts keep their metric wording. This route and its query variants have no ` | Bloxodes` suffix.
- **Reads:** existing tables and indexes only, each with a 3-second abort deadline and its own five-minute last-good cache in `stats-chart-cache.ts` (capped at 2,048 keys, least recently used dropped first). On a cache miss the page waits for these reads, so a slow database can delay it by up to 3 seconds. A slow or failed read hides only its own card. A card with too little data hides instead of showing an empty state.

## The stats worker

All VPS stats and data jobs run in short-lived `bloxodes-stats-worker:production` containers built from `Dockerfile.stats-worker`. The same image runs the Northflank HOT job.

- The image build runs `npm run stats:worker:smoke`.
- `scripts/ops/vps-build-stats-worker.sh` (installed as `bin/build-image.sh`) builds only an exact approved 40-character SHA, smoke-tests it, keeps the old healthy image as `last-known-good` and promotes the new one. The nightly 00:05 rebuild uses the pinned approved SHA. Never rebuild from moving `production` HEAD.
- `bin/run-job.sh` (`scripts/ops/vps-run-job.sh`) repeats the smoke before every job and falls back to `last-known-good` if needed. It also handles locks, timeouts, state files and logs under `/home/ravitejaknts/bloxodes-stats-worker/logs`.
- Northflank rebuilds only when worker runtime paths change (Dockerfile, package manifests, `scripts/`, needed web source, `types/`, `data/`, `env/config.json`).

The worker runs separately from the website. Merging code doesn't update it until a new SHA is approved and built. The current pin is in `/home/ravitejaknts/bloxodes-stats-worker/approved-worker-sha` on the VPS, and the promoted image carries the same SHA in its `com.bloxodes.source-sha` label. Before changing the crontab, save a copy with `crontab -l` in `/home/ravitejaknts/bloxodes-stats-worker/crontab-backups/`.

A worker change is done only when the Northflank build succeeds, one HOT run succeeds, the VPS image is promoted, and a VPS job plus index rebuild move production health forward.

## Monthly reports

One report a month at `/stats/reports/roblox-<month>-<year>`, from October 2026. The page, every chart and every number come from code; the Content Factory writes only the words around them and publishes with `content:publish`. No code change per month. June to September 2026 are older hand-built pages (`apps/web/src/data/reports/`, `apps/web/src/app/(site)/stats/reports/roblox-*-2026/`) and stay as they are.

```text
report:build (production, read-only) -> data/ (charts, facts, insights, writer notes)
Content Factory: context (Luna) -> copy (Haiku) -> report:assemble -> review (Luna)
content:publish stats-report@1 -> stats_reports -> /stats/reports/[slug]
```

**Commands** (run from a main checkout; the factory runs them through `bin/stats-report`):

| Command | Does |
| --- | --- |
| `npm run report:build -- --month YYYY-MM --out <abs-dir> --allow-prod-read` | Reads the month from production and writes `<dir>/data/`: `data-check.json`, `facts.json`, `charts/<id>.json`, `insights.json` (up to 40 ranked comparisons), `writer-notes.md`, `games.json`, `manifest.json` (hashes). Raw query caches go in `<dir>/raw/`. Never writes a database. Exit 2 when the month isn't `ready`; `data-check.json` says `not-ready` or `invalid` and why. |
| `npm run report:chart -- --data <dir>/data --kind game-lines\|genre-lines\|top-list\|compare-bars --id extra-N ...` | Adds up to 3 extra charts from the raw cache. Values always come from data. |
| `npm run report:assemble -- --bundle <dir> --reply <file>` | Turns the writer's reply (format: the factory's `prompts/haiku-stats-report.md`) into `report.json` and runs the publish validation without a database. |
| `npm run content:publish -- --bundle <dir> [--target production --apply --allow-prod] [--visibility hidden\|public] [--update-published]` | `stats-report@1` (`contracts/stats-report/v1/`). Without `--apply` it's a read-only dry run against production; the factory's `bin/stats-report check` runs that, and `publish` runs the dry run then the production apply, with no managed-development step. Checks hashes, `ready` status, chart order, links, the copy check and the number check (every number in the copy must match the frozen data), makes the 1200×630 feature image (stored in the production `bloxodes-media` bucket, its URL built from the target's Storage URL), writes `stats_reports`, reads it back, revalidates and checks the live page. Default visibility is `hidden`. |
| `npm run content:status -- --stats-report <slug>` (production by default) | The stored row's state. |

**Data rules:**

- Player value per game-day is `coalesce(avg_playing, playing)`. A full day has at least 90% of the month's median daily row count; other days are gaps, never filled in. A month is `ready` once it has ended, its last day is rolled up and at least 90% of its days are full.
- Comparisons use the previous month only if it's also valid, and never months before September 2026 (coverage was much smaller before 2026-08-10).
- A game ranks with data on 80% of full days. Negative `visit_delta` is dropped. Ratings need 100 votes. Trend charts use Monday weeks with 6 full days, from 2026-08-10. Genres `All`, empty and null count as `Other`.
- Fixed charts: `players-daily`, `busiest-hours`, `top-games`, `top10-weekly`, `concentration`, `movers`, `new-games`, `genre-share`, `genre-trends`, `genre-table`, `rating-vs-size`, `session-length`, `update-effect`, `top100`. A chart whose data fails its check is left out and named in `data-check.json`:
  - `busiest-hours` needs 80% cell coverage and no adjacent-hour jump over 35% from the top 1,000 games' hourly rows. October 2026 failed (55 of 168 cells under coverage), so it's left out until hourly coverage improves.
  - `update-effect` uses a top-100 game's first publish after 7 quiet days, with 7 full days on each side, and needs at least 4 of them. Raw `updated` events fire on every publish, so they aren't meaningful on their own.

**Page and storage:** `stats_reports` holds one row per month (text, the frozen chart data, feature image, `visibility`). Anonymous reads see only `public` rows. `apps/web/src/app/(site)/stats/reports/[slug]/page.tsx` renders it with the chart components in `apps/web/src/components/reports/stats-report/`; static report folders win over the dynamic route. `buildModel` writes canonical `<slug>-<id>` game slugs for new reports, and `ReportPage` (`stats-report-links.ts`) plus `TableChart` also rewrite older stored non-ID `/stats/games/<slug>` links to their canonical `<slug>-<id>` URLs on render. A `hidden` report renders at its URL with `noindex` and stays out of the archive, rail, home, sitemap and feed. `apps/web/src/lib/stats-reports.ts` merges public rows with `published.ts` for every list.

## Known issues

- The hourly current-index rebuild (`refresh_stats_current_indexes_serialized`) deletes and rewrites all of `stats_game_current_index` (about 103,000 rows, 14 indexes), updates every row again with tier-aware baselines, then rebuilds the creator index. It averaged about 156 s in the week to 2026-12-01 and has a 420 s limit; at its old 240 s limit it failed 9 of 168 runs, leaving the lists an hour old. Writing baselines in the first pass, or only changed rows, would cut it if run times keep climbing. If the 00:02 daily rollup's full pass fails, it retries in universe chunks (its function limit is 180 s since 2026-12-01). The rank hourly table gains about 1.6M rows a day. The chained hourly prune deletes the oldest rows first in 10,000-row batches, up to 6M rows per table a night, halves the batch after a timeout and records `partial` with the rows it deleted after three timeouts. Both hourly history tables become eligible for autovacuum after 200,000 dead rows and autoanalyze after 1M changed rows; check `pg_stat_user_tables` dead-row counts after large prunes. Hourly history reached back to June 20 in October 2026 and clears to 90 days over the following nights. The 01:05 daily platform summary scans `roblox_universe_stats_daily` without a date-first index and can still fail; when it does, daily-resolution charts end a day early.
- The hourly platform summary adds up only the games sampled in each hour. HOT games land in alternate hours, so the 24-hour player chart zig-zags between about 10K and 13M. Daily views are not affected.
- `peak_players` in `roblox_platform_stats_hourly` / `_daily` adds up each game's own peak, and games peak at different times, so it overstates the real concurrent peak (33.9M against about 16M real in October 2026). Don't show it as "peak players"; the Players by day calendar uses daily average players.
- Daily rank snapshots aren't scheduled. `roblox_universe_rank_snapshots_daily` has no rows after 2026-08-09, so no page section should read it until the job is scheduled again.
- October 2026 daily rollups are missing for Oct 9 and Oct 16 and partial for Oct 18 (the 00:02 job failed or didn't run). Hourly rows still exist until about 2027-01-07, so `stats:rollup-daily -- --date <day> --finalize` through the VPS `run-job.sh` can backfill them. Until then those days are gaps in the October report.
