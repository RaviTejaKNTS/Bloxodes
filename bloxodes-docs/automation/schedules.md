# Schedules

Last verified: 2026-12-01

Every recurring job, by where it runs. If you add, move or remove a schedule, update this file and [monitoring.json](monitoring.json) in the same change. Build it the way Cockpit's `workflow/runners.md` says, so it survives restarts, crashes and overloads. `monitoring.json` gives each job its name and description in the automation dashboard at `https://monitor.ravitejaknts.com`.

Time zones: homelab timers and T3 schedules use IST. VPS cron, Northflank and GitHub cron use UTC.

## T3 schedules (MacBook Pro)

All run with full access in the "Bloxodes Content Factory" project on the MacBook Pro, in its root checkout, except the game article run, which gets its own worktree. The Roblox article run uses Codex `gpt-6.1-sol` high; the game article, other games, Roblox wiki and codes runs use Claude Opus 5.5 high. They have standing permission to publish (wikis and articles with `content:publish`, codes pages with `codes:publish`) and to commit and push the factory repo. None opens code PRs.


| Schedule | Time | Does |
| --- | --- | --- |
| Bloxodes wiki daily (Content Factory) | Daily at 21:00 IST | Runs the factory's `bin/wiki-turn` and alternates by day. Roblox days (every second day from 2026-11-30, by IST date): `roblox-wiki-main` claims the top-ranked uncovered Roblox game that passes the game tests (players look things up for it, at least 3 real collections) in the [Roblox Wiki Queue](notion-queues.md) and builds and publishes its hub and collections. Other days: `franchise-wiki-main` takes the lowest-Priority `Ready` row from the [Other Games Queue](notion-queues.md#other-games-queue), or with none finds one popular uncovered game with at least 3 real collections, plans it in a new row (Added by `Agent`) and builds it. One game per run; none if nothing qualifies. The old "Bloxodes Roblox wiki every 2 days" and "Bloxodes other games every 2 days" schedules are paused. |
| Bloxodes Roblox articles daily (Content Factory) | Daily, 19:30 IST (09:00 US Eastern, ahead of US evening play) | `article-main`: picks fresh Roblox topics itself with the [topic tests](../content/articles.md#topic-tests) (new or rising, players looking for it, room to compete on Bing, enough facts), also judging rows still waiting in the Notion [Article Queue](notion-queues.md#article-queue). Writes 0 to 7 a run: the builder (the `researcher` role) researches them, Haiku writes them, and the factory's `bin/article publish` publishes them (`content:publish` from the MacBook Pro's Bloxodes checkout). |
| Bloxodes game articles twice a day (Content Factory) | Every 12 hours, about 10:52 and 22:52 IST | `game-article-main`: writes the owner's rows from the Notion [Game Article Queue](notion-queues.md#game-article-queue) first, then finds its own topics for non-Roblox games that pass the [topic tests](../content/articles.md#topic-tests), adds them to the queue (Added by `Agent`) and writes them in the same run. Up to 7 a run. Publishes through `bin/article game-publish`. |
| Bloxodes codes pages every 12 hours (Content Factory) | Every 12 hours, about 01:19 and 13:19 IST | `codes-main`: builds and publishes a codes page for every `New` row in the [Codes Queue](notion-queues.md#codes-queue), plus `Claimed` rows older than 12 hours. The builder (the `researcher` role) researches, Haiku writes through `bin/haiku-write`, and `bin/codes publish` publishes. Paused by the owner (disabled in T3). |

The prompts live in the T3 scheduler, not the repo. Keep them short: the selection rule, the skill and the publishing go-ahead. A new T3 schedule copies its model, effort, runtime and workspace from the thread that creates it, and an agent can't change those afterward. So create it from a Full access thread, then have the owner set the rest in T3's schedule settings. These runs need the root checkout and full access: in a sandbox `content:publish` can't reach the database.

Runs can overlap, and they share the root checkout. Each one claims its own queue row and commits only its own content folder.

## T3 schedule (homelab)

| Schedule | Time | Does |
| --- | --- | --- |
| Bloxodes monthly stats report (Content Factory) | Daily, about 09:30 IST | `stats-report-main` in the "Bloxodes Content Factory" project on the homelab, Claude Opus 5.5 high, full access. T3 gives each run a new worktree made from `origin/main`, so it doesn't use the root checkout. `bin/stats-report due` finds the newest finished month with no report; most days that's `none` and the run settles at once. On the 1st (once the month's last daily rollup is in) it builds the data, has the builder (the `researcher` role) gather the month's events and fact-check, has Haiku write, and publishes with `content:publish`. Visibility comes from the factory's `content/stats-reports/VISIBILITY`. A missed day is caught up by the next run. A report that passes `check` is committed to the factory's `main` as "awaiting publication" before the publish step; a later run that finds it there skips the build, research and writing and only retries publishing. Each run deletes its `raw/` cache (about 1.5 GB) at the end. Paused on 2026-11-13 until October 2026 can publish: managed development is over its storage limit, and the fixes in pull requests 221 and 225 wait on it. |

## Homelab (systemd)

All units run from `/srv/data/bloxodes-automation-runtime/current`. Article discovery reads `/etc/bloxodes/article-automation.env` (it needs `NOTION_ARTICLE_QUEUE_TOKEN` and the Groq key, no managed-development credentials). Codes discovery reads `.envs/targets/production.env` and `.envs/pipelines/codes.env` from `/srv/data/projects/Bloxodes`.

| Unit | When | Does |
| --- | --- | --- |
| `bloxodes-article-discovery.timer` | Switched off on 2026-11-30 | Was `articles:curate`, then `articles:discover`, adding `Pending` rows to the [Article Queue](notion-queues.md#article-queue). The article runs now pick their own topics. The unit files stay installed and disabled; the installer keeps it disabled. |
| `bloxodes-codes-discovery.timer` | 01:15, 07:15, 13:15, 19:15 IST, up to 5 minutes later | `codes:discover`: adds new Beebom and RobloxDen codes games to the [Codes Queue](notion-queues.md#codes-queue). Needs `NOTION_CODES_QUEUE_TOKEN`. State in `/srv/data/bloxodes-automation-runtime/state/codes-discovery/`. Enable once with `sudo systemctl enable --now bloxodes-codes-discovery.timer`. |
| `bloxodes-site-health.timer` | every 5 minutes | `node scripts/ops/site-health-monitor.mjs`: opens a `[site-health]` GitHub issue after two failed `/api/health` checks and closes it on recovery. The health check also fails when an IndexNow send failed in the last 24 hours. It also requests two made-up URLs twice each and opens an `[error-page-cache]` issue (and exits 1) if Cloudflare serves a 4xx/5xx from its cache; see [Cloudflare](../infrastructure/cloudflare.md#caching). It also reads `docker ps` on the VPS over SSH (the homelab's `~/.ssh/bloxodes_deploy_ed25519`) and keeps a `[container-health]` issue open while a `supabase-*`, `realtime-dev.supabase-*` or `bloxodes-web` container is unhealthy or restarting in 3 checks in a row (at least 10 minutes); containers without a health check, such as `supabase-meta`, only count when restarting. Six failed SSH reads in a row (at least 25 minutes) fail the unit. It also counts the items in the `ItemList` structured data of `/catalog/roblox-decal-ids` and `/catalog/roblox-music-ids` and keeps an `[empty-catalog]` issue open when either lists 0 items in 2 checks in a row; a page that doesn't load leaves the issue as it is. Needs no env file; uses the `teja` `gh` login. The installer installs it but, like any new timer, it must be enabled once with `sudo systemctl enable --now bloxodes-site-health.timer`. |

Article writing and publication run in the Content Factory. The homelab writer, publication and audit units were removed on 2026-10-30; the installer removes them if it finds them, and restores the old units if activation fails.

The runtime is a separate release from the repo. Merging code doesn't change it. See [articles](../content/articles.md#runtime-releases).

## VPS (cron, user `ravitejaknts`)

Jobs run in short-lived `bloxodes-stats-worker:production` containers through `bin/run-job.sh`, which handles locks, timeouts and logs. `JOB_OVERALL_TIMEOUT_SECONDS` bounds the whole invocation (lock wait, image build, smoke checks and the job container; default 15,000 s), and `JOB_TIMEOUT_SECONDS` still bounds the job container on its own. The inner container timeout runs with `--foreground` so it stays in the overall timeout's process group: when the overall deadline hits, the Docker client gets TERM and the wrapper removes its job, smoke, fallback and build containers, records the failure and releases its locks within the 30-second kill grace. The checked-in copies are `scripts/ops/vps-universe-stats.crontab` and `scripts/ops/vps-scheduled-automation.crontab`.

| Group | Schedule (UTC) |
| --- | --- |
| Revalidation and cache warming | every minute |
| Worker image rebuild from the approved SHA | 00:05 daily |
| Universe NEW | :07 every 2 hours |
| Universe priority discovery | :22 hourly |
| Universe WARM | :32 every 6 hours |
| Universe COLD, then current index | :47 hourly |
| Hourly playing ranks | :30 hourly |
| Universe strict audit | :10 every 6 hours |
| Daily rollup, prune, audit | 00:02 |
| Worker ledger reconcile | 00:10 |
| Platform hourly summary (3-hour window) | every 5 minutes |
| Platform daily summary | 01:05 |
| Game passes for wiki hubs and the top 100 HOT games (`refresh:wiki-game-passes -- --include-hot`; lock `roblox-universe-discovery`, 300 s lock wait, 600 s timeout) | 03:18 |
| Badges for wiki hubs and the top 100 HOT games (`refresh:stats-badges`; same lock, wait and timeout) | 03:38 |
| Codes refresh | 00:00, 06:00, 12:00, 18:00 |
| Roblox virtual events collect | 00:15 |
| Puzzles | 04:10, 04:45, 05:00, 05:30, 07:10, 08:10, sweep 08:30, audit 08:45 |
| Music IDs | 06:20 |
| Decal IDs | 06:55 |
| Free item candidates, then verification | 07:00, 07:30 |
| Catalog item discovery | 03:05, 09:05, 15:05, 21:05 |
| Catalog item enrichment | :42 in hours 02–05, 08–11, 14–17, 20–22 |
| Item stats | tier 01:05; NEW :55 most hours; HOT :32; WARM 01:32/07:32/13:32/19:32; COLD 23:32; resale :17 every 3 hours |
| Item index, rollup, audit | index :45 hourly; rollup 01:25; audit :55 every 6 hours |
| Promo rewards | Wednesday 09:40 |
| Catalog page dates (`catalog-membership-dates`, 120 s limit for the whole run; see [data refreshes](../content/data-refreshes.md#catalog-page-dates)) | every 10 minutes |
| Boot recovery | `@reboot` |

The same crontab also has two non-Bloxodes entries (Basebuddy demo reset, a GitHub analytics collector). Leave them alone.

## Northflank

| Job | Schedule (UTC) | Does |
| --- | --- | --- |
| `stats-hot-hourly` | :12 hourly | Universe HOT refresh. |

It's the only Northflank job. It runs in team `ravitejakntss-team`, the only Northflank team we use. `infrastructure/northflank-stats.env` holds its one token, as `NORTHFLANK_STATS_API_TOKEN_1`.

## GitHub Actions

Scheduled:

| Workflow | Schedule (UTC) | Does |
| --- | --- | --- |
| `managed-dev-cleanup.yml` (Managed development cleanup) | Sundays 21:40 (Mondays 03:10 IST) | Deletes superseded collection datasets in managed development and vacuums. Waits in the `bloxodes-managed-content-qa` lane. Fails when the database passes 450 MB. See [Supabase](../data/supabase.md#managed-development). |

Event-driven: `pull-request.yml`, `codex-review.yml`, `dokploy-production-deploy.yml`, `schema-release.yml` (called by the others), `managed-content-qa.yml`, `publish-content.yml`. See [release](../operations/release.md).

Manual only: `automation-runtime.yml` (packages the homelab runtime), `manual-web-audit.yml`, and the old codes workflows `discover-beebom-codes.yml` and `generate-queue.yml`.
