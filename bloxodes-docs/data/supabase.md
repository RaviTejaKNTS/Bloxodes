# Database

Last verified: 2026-12-01

Two Supabase databases: production (self-hosted on the VPS) and managed development (Supabase cloud). There is no local Supabase.

## Production

- **API:** `https://database.bloxodes.com`. Studio at `https://studio.bloxodes.com` (basic auth). Media at `https://media.bloxodes.com`.
- **Stack:** Compose project in `/home/ravitejaknts/bloxodes-supabase` on the VPS. Postgres 17.6, PostgREST 14.12 (behind the `supabase-rest-proxy` socat bridge, which shares `supabase-rest`'s network: after restarting `supabase-rest`, restart `supabase-rest-proxy` too, or the API returns 502), Kong 3.9.1, GoTrue 2.189, Storage 1.60.4 (file backend, public bucket `bloxodes-media`), Realtime, Supavisor, Edge Runtime 1.74, Studio, postgres-meta, imgproxy.
- **PostgREST health:** the `supabase-rest` health check (`postgrest --ready`) calls PostgREST's admin server on `127.0.0.1:3001`. If the container shows `unhealthy`, that admin server has stopped while the API keeps answering, and PostgREST is degraded: from about 2026-11-07 to 11-30 it stayed that way and reset 400 to 1,700 connections a day (`socat ... read(5): Connection reset by peer` in `supabase-rest-proxy` logs, `upstream prematurely closed` in Kong's), which reached the site as 502s on writes. Fix: `docker restart supabase-rest`, then `docker restart supabase-rest-proxy` (about 11 seconds of API errors). The homelab's site-health check opens a `[container-health]` GitHub issue when any Supabase container or `bloxodes-web` stays unhealthy or restarting in 3 checks in a row, 5 minutes apart (see [schedules](../automation/schedules.md#homelab-systemd)).
- **`media.bloxodes.com/robots.txt`:** Kong's `media-robots-txt` service (in `volumes/api/kong.yml`, limited to that host) answers with `User-agent: *` / `Allow: /` through `request-termination`, so crawlers don't get the catch-all `dashboard` route's 401. `database.bloxodes.com/robots.txt` still returns 401. Kong renders `kong.yml` only at start: after editing it, restart Kong with all five Compose files, or stage the same change in the rendered `/usr/local/kong/kong.yml`, check it with `kong config parse`, and run `kong reload`.
- **Long REST calls:** the `authenticator` role caps every statement at 8 s. PostgREST applies a called function's own `statement_timeout` to the whole request, so long service jobs set one on the function: `rollup_roblox_universe_stats_daily` 180 s, `refresh_stats_current_indexes_serialized` 420 s. Kong's `rest-v1` service waits up to 600 s (`read_timeout: 600000` in `volumes/api/kong.yml`, raised from 300 s on 2026-12-01), so keep any function limit under that. A function-level `set_config('statement_timeout', ...)` inside a running call doesn't extend it; only the top-level function's setting counts.
- **Logs:** Docker's default rotation is 10 MB × 3 files per container. Kong, which logs every API request, uses 50 MB × 5 through `docker-compose.kong-logs.yml` (several hours instead of about 35 minutes); recreate Kong with all five files (`docker-compose.yml`, `.pg17`, `.rest-proxy`, `.dokploy-proxy`, `.kong-logs`). Postgres logs statements slower than 2 s (`log_min_duration_statement = 2000`, set with `ALTER SYSTEM`).
- **Database shared memory:** `shm_size: 1gb` on the `db` service in `docker-compose.pg17.yml` (raised from Docker's 64 MB default on 2026-10-24 after SQLSTATE 53100 errors). The running container was created from `/home/codex-admin/bloxodes-supabase`, a symlink to the same folder; run Compose from that path so the config hash matches and only intended changes recreate a container.
- **Edge Functions:** `revalidate` and `cache-warm` are ours. `main` and `hello` are vendor defaults.
- **Extensions:** `pg_net` and `supabase_vault`. No `pg_cron`; the minute workers are called from VPS cron.
- Postgres stays private inside the VPS. Schema changes reach it only through GitHub over HTTPS Studio.

## Rotating the production keys

`JWT_SECRET` signs `ANON_KEY` and `SERVICE_ROLE_KEY`. Kong doesn't check keys on `/storage/v1/` or `/functions/v1/`, and Storage verifies tokens itself, so removing a leaked key from Kong doesn't revoke it. Only a new `JWT_SECRET` does. Supabase Auth signs user tokens with the ES256 key, and the `sb_*` and `*_ASYMMETRIC` keys use their own signing, so they keep working. The website is affected for about 90 seconds, until step 5 finishes.

1. Back up `.env`, `env.stats-worker` and the crontab. Between HOT runs, comment out the crontab's `bloxodes-stats-worker/bin/` lines.
2. In `.env`, set a new alphanumeric `JWT_SECRET` and put its unpadded base64url form in the `k` of the `oct` entry in both `JWT_KEYS` and `JWT_JWKS`. Sign a new `ANON_KEY` and `SERVICE_ROLE_KEY` with HS256, keeping the `role` and `iss` claims.
3. From `/home/codex-admin/bloxodes-supabase`, with all five Compose files, run `docker compose <files> up -d --no-deps --no-build rest rest-proxy auth storage realtime functions supavisor studio kong`, then restart `supabase-rest-proxy`. Leave `db` running: it reads `JWT_SECRET` only when a new database is first set up, and the next full `up` recreates it. Realtime re-seeds its tenant secret on start.
4. In the database, as `supabase_admin`, run `alter database postgres set "app.settings.jwt_secret"` with the new secret and `vault.update_secret` on `revalidate_cron_jwt` with the new service role key.
5. Put the new keys in every other store:
   - VPS `env.stats-worker`: `SUPABASE_SERVICE_ROLE`.
   - Homelab `targets/production.env`: `SUPABASE_SERVICE_ROLE`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - GitHub: secrets `SUPABASE_SERVICE_ROLE` and `SUPABASE_ANON_KEY`, variable `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - Dokploy web env: `SUPABASE_SERVICE_ROLE` and `SUPABASE_ANON_KEY`, then redeploy. The website doesn't read the anon key in the browser, so the current image is fine and no rebuild is needed.
   - Northflank `stats-hot-hourly` runtime env: `SUPABASE_SERVICE_ROLE`.
6. Check that the old service role key gets `401` on `/rest/v1/` and `403` on `/storage/v1/bucket`, and that the new key gets `200`. Check `/api/health?scope=deploy`, then restore the crontab and confirm one VPS job and one HOT run succeed.

Old `.env` backups on the VPS keep the old keys, which no longer work after this. Northflank's job holds a full-access key, so include it in every rotation.

## Managed development

- A Supabase cloud project at HTTPS `*.supabase.co` (project `bbtcaurrtyoukvjbxbbj`). Credentials in `.envs/targets/managed-dev.env`.
- All workstation, agent and CI authoring work happens here: previews, imports, article queues, content QA.
- It's remote but not production. Don't call it "local".
- Every collection publish adds a new dataset revision (`wiki_collection_datasets`, `game_collection_datasets` and their items) and keeps the old one. `managed-dev-cleanup.yml` runs `scripts/ops/prune-managed-dev-datasets.mjs --apply` weekly in the `bloxodes-managed-content-qa` lane, so it never prunes while selected content QA reads development. It deletes revisions older than 2 days that were created before the revision their page publishes now, then vacuums. Revisions staged after the published one, and every revision of a page with nothing published, are kept. The job fails when the database passes 450 MB; the free plan limit is 500 MB. It needs `MANAGED_DEV_SUPABASE_ACCESS_TOKEN` and never touches production. Without `--apply` it only counts.

## Moving data between them

- **Schema** moves forward only, as migrations in `supabase/migrations/`, through GitHub. See [release](../operations/release.md#schema).
- **Content** moves to production only through the selected publishers in `publish-content.yml`, or `content:publish` for Roblox and franchise wiki bundles and article bundles. Rows are never copied by cloning a database.
- `npm run sync:managed-dev-public-sample` copies a public production sample into development (dry run unless `--apply`).
- `sync:production-collection-runtime:managed-dev` copies missing published collection revisions from production into development. It never writes production.

## Table families

| Area | Main tables |
| --- | --- |
| Codes | `code_pages`, `codes` |
| Articles | `articles`, authors, `article_source_images` |
| Roblox wiki | `roblox_wiki_registry`, `wiki_pages`, `wiki_collection_pages`, `wiki_collection_datasets`, `wiki_collection_items` |
| Non-Roblox games | `games` and `game_*` (see [franchise](../content/franchise.md#data)); `games.url_style` picks each namespace's URL style (see [URLs](../content/urls.md#other-games)) |
| Engagement | `quiz_pages`, `checklist_pages`, `checklist_items`, `events_pages`, `tools` |
| Catalog | `catalog_pages` and the `roblox_*` ID and item tables |
| Stats | `roblox_universes`, `roblox_universe_stats_*`, rank snapshots, current indexes, `stats_job_runs` |
| Puzzles | `puzzle_pages`, `puzzle_answers`, `puzzle_sync_runs` |
| Users | accounts and sessions, `comments`, `user_*_progress`, `game_*_progress` |
| Cache | `revalidation_events`, `cache_warm_events` and their worker run tables |
| Routes | `site_routes`, `site_route_conflicts` (see [URLs](../content/urls.md#route-table)) |

Generated types for the shared game tables live in `supabase/types/shared-games.ts`. `supabase/schema.sql` is a dump of the production public schema.

## Rules

- Migrations are immutable once committed. CI rejects edits and deletions.
- A rejected migration that only reached managed development is retired, not deleted: its exact SQL moves to `supabase/migrations_archive/`, `managed_dev_retired_migrations` in `supabase/migration-policy.json` pins its hash and its forward cleanup migration, and the development ledger rows stay as they are. CI checks the archived bytes and that the cleanup removed the objects. Production never runs archived SQL. First used for PR #215's catalog triggers on 2026-11-09.
- A new migration must work with the currently running app. Drop old tables or columns only in a later migration, after the app stops using them.
- Never expose the service role or `sb_secret_*` keys to the browser, mobile app or extension.
- Collection and quiz data lives only in the database. The repo holds no runtime content JSON.
- A data-only migration that must not fire triggers (no `updated_at` or sitemap date change, no revalidation or IndexNow work) uses `set local session_replication_role = replica` around plain `UPDATE`s and restores the runner's settings at the end. Restore the role with `SET LOCAL` (run through `execute` in a `DO` block if it comes from a saved value), not `set_config()`, which Supabase's managed `postgres` role can't use for it. Never use `ALTER TABLE … DISABLE TRIGGER`: it takes a SHARE ROW EXCLUSIVE lock that blocks writes to the table until the shared migration transaction commits.
- `site_routes` triggers serialize URL changes with one transaction advisory lock. A transaction that writes several page tables must write them in the route migration's lock order: `games`, then `game_*` pages (collections last), then Roblox pages.

## Known issues

- `supabase-meta` has its health check turned off on purpose (it used to leak processes). It's running fine.
- `supabase/config.toml` still has the old local project ID `roblox-codes`. It's harmless.
- `game_generation_queue` and `article_generation_artifacts` have no code left. Drop them in a later migration.
