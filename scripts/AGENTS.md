# Scripts Guide

Scope: `scripts/`.

These files are operational jobs, collectors, CI verifiers, and guarded content publishers. Many are side-effectful. Full system documentation lives in `bloxodes-docs/` (start with `bloxodes-docs/overview.md` and `bloxodes-docs/automation/schedules.md`).

## Default rules

- Stay in the T3-assigned task worktree. Run checks, tests, builds and browser QA on GitHub, not locally (the one scoped exception is `content:publish`, which Content Factory runs from a clean main checkout).
- Prefer the `package.json` script alias when one exists.
- Keep shared helpers in `scripts/shared/` and group new scripts by task area.
- Use `scripts/shared/load-env.ts` for env loading (`env/config.json` owns profiles and overlays; never add root `.env*` fallbacks).
- Never print, log or commit secrets.
- Anything that runs on a schedule must follow `workflow/runners.md` in the Cockpit checkout and be listed in `bloxodes-docs/automation/monitoring.json` and `bloxodes-docs/automation/schedules.md` in the same PR.
- When a script changes pipeline behavior, schedules, env ownership or side effects, update the owning `bloxodes-docs/` file in the same PR (report the change to the `lead` agent if you are a sub-agent).
- Keep editorial slugs separate from `roblox_universes.slug` (which belongs to `/stats/games/*`). Never copy `roblox_universes.slug` into `code_pages.slug`, `wiki_pages.slug`, `wiki_collection_pages.wiki_slug`, `events_pages.slug`, `checklist_pages.slug`, or `quiz_pages.code`.

## Content Factory and publishing scripts

Automated authoring (Roblox and franchise wikis/collections, Roblox and game articles, new codes pages, monthly stats reports) runs in the separate `bloxodes-content-factory` repo and invokes commands here through `bin/publisher`:

- `content/roblox-wiki-cli.ts` (`content:publish`, `content:status`, `content:candidates`, `content:deployed-sha`): publishes `roblox-wiki@1`, `game-wiki@1`, `article@1`, `game-article@1`, `article-links@1` and `stats-report@1` bundles directly to production after dry-run checks, production guard checks (`shared/local-content-publication-guard.ts`), media upload/readback, revalidation, and live URL verification.
- `articles/`: Notion queue CLIs (`articles:queue:*`, `game-articles:queue:*`), `articles:inventory:production`, `articles:related`, `articles:similar`, `articles:links:*`, and `release-completed-articles.ts` / `article-game-identity.ts` helpers used by `content/article-publish.ts`.
- `content/`: `check-public-copy.ts` (enforces `bloxodes-voice` and `public-provenance.ts`), `check-article-links.ts`, `check-article-media.ts`, `check-article-image-readiness.ts`, `collect-article-images.ts`, `sync-article-image-provenance.ts`, `roblox-collection-copy.ts`, and `import-content-final.ts` / `import-tool-finals.ts` (used by `publish-content.yml`).
- `codes/`: `codes:discover` (homelab timer), `codes:context`, `codes:publish` (using `shared/code-page-pipeline.ts`), `refresh:codes` (`update-codes.ts` on VPS), and `upsert:code-page` (`publish-content.yml`). Code rows come from `update-codes.ts` (`source_url` = RobloxDen, `source_url_2` = Beebom); never seed codes manually.
- `reports/`: `report:build`, `report:chart`, `report:assemble` for monthly Roblox stats reports (`contracts/stats-report/v1/`). `apps/web` also imports formatting helpers from `reports/format.ts`.

## CI, QA, and selected-content release scripts

- `ci/`: GitHub PR scope (`change-scope.mjs`), selective review scope (`review-scope.mjs`), CI-only read data server and fixtures (`data-server.mjs`, `data-schema.mjs`, `data-query.mjs`, `data-seed.mjs`, `fixtures/`, `assert-isolated-data.mjs`), schema manifest (`schema-manifest.ts`), managed schema apply (`managed-schema.ts`), migration proofs (`migration-*.mjs`), and `publish-content.ts` + `managed-checklists.ts` + `selected-roblox-qa.ts` + `selected-franchise-qa.ts` for GitHub `publish-content.yml` / `managed-content-qa.yml`.
- `collections/`, `franchise/`, `games/`, `minecraft/`: dataset checks (`audit:game-collection-datasets:v2`, `check:game-collection-data`), runtime sync publishers (`sync:game-wiki-runtime`, `sync:game-collection-runtime`, `publish:franchise-wiki-hubs`, `sync:franchise-collection-runtime`, `publish:game-pages`, `publish:minecraft-tools`). Collection media runs up to 8 concurrent R2 operations via `shared/publish-network.mjs`.
- `routes/`: `site-routes-report.ts` (`routes:report`), `cold-start-redirects.mjs`, and redirect/route-parity fixtures tested in `pull-request.yml`.
- `quality/`: `site-audit.ts`, `verify-published-url.ts`, `validate-published-content.ts`, `edge-contracts.ts`, `playwright-markdown-reporter.ts`.

## Recurring VPS, Northflank, and homelab scripts

See `bloxodes-docs/automation/schedules.md`, `bloxodes-docs/content/stats.md`, and `bloxodes-docs/content/data-refreshes.md` for full schedules and limits.

- `universes/`: tiered universe stats (`update-universe-hourly-stats.ts`, `discover-priority-roblox-universes.ts`, `enrich-roblox-universes.ts`, `rank-universe-stats.ts`, `rebuild-stats-current-indexes.ts`, `rollup-universe-daily-stats.ts`, `prune-universe-hourly-history.ts`, `refresh-platform-stats.ts`, `refresh-wiki-game-passes.ts`, `refresh-stats-badges.ts`, `audit-universe-stats-workflow.ts`, `assign-universe-stats-tier.ts`).
- `items/`: item stats (`assign-item-stats-tier.ts`, `update-item-hourly-stats.ts`, `sync-item-resale-history.ts`, `rollup-item-daily-stats.ts`, `rebuild-stats-item-indexes.ts`, `audit-item-stats-workflow.ts`).
- `catalog/`: Marketplace item discovery/enrichment, free-item candidate import and Roblox verification, promo rewards refresh, `refresh-catalog-membership-dates.ts`, `seed-catalog-pages.ts`, and `sync-game-specific-id-sources.ts` / `seed-game-specific-id-usage.ts`.
- `music/`, `decal-ids/`, `puzzles/`, `events/`: VPS collectors (`collect-top-100-songs.ts`, `collect-curated-roblox-music-ids.ts`, `rerank-roblox-music-ids.ts`, `run-decal-id-refresh.ts`, `sync-puzzles.ts`, `audit-puzzle-pipeline.ts`, `collect-roblox-virtual-events.ts`).
- `ops/`:
  - VPS worker manifests and wrappers: `vps-universe-stats.crontab`, `vps-scheduled-automation.crontab`, `vps-run-job.sh`, `vps-build-stats-worker.sh`, `smoke-stats-worker.ts`, `reconcile-worker-ledger.ts`, `vps-boot-recovery.py`, `install-vps-boot-recovery.sh`.
  - Homelab runtime and monitoring: `site-health-monitor.mjs`, `github-incident.mjs`, `prepare-automation-runtime.sh`, `install-homelab-automation.sh`, `verify-runtime-package.mjs`, `relocate-automation-state.py`, `systemd/bloxodes-site-health.*`, `systemd/bloxodes-codes-discovery.*`.
  - Production releases and checks: `release-production-schema.ts`, `release-production-edge-function.ts`, `studio-container-psql.mjs`, `dokploy-container-psql.mjs`, `run-with-production-build-env.mjs`, `prune-managed-dev-datasets.mjs`, `check-platform-sync.ts`, `optimize-heavy-media.ts` (dry-run by default; run with `node --import tsx scripts/ops/optimize-heavy-media.ts`; production writes require `--apply --allow-prod`).

## Local operator and dev scripts

- `dev/`: `setup-worktree.sh` / `setup-worktree.mjs` (links `.envs` and creates `tmp/` without installing packages), `env-doctor.ts`, `check-env-contract.ts`, `check-migration-integrity.ts`, `check-managed-dev-readiness.ts`, `start-managed-dev.ts`, `start-prod-dev.ts`.
- `ads/`: `audit-journey-catalog-dom.ts`, `audit-journey-catalog-browser.ts`, `audit-ad-slots.ts` (see `.agents/skills/bloxodes-simplify-journey-dom/SKILL.md`).
- `automation/`: `enqueue-revalidation-events.ts`, `warm-cloudflare-cache.mjs`, `cloudflare-emergency-cache.mjs`, `audit-html-size.ts`.
- `comments/`: `hide-comments-with-links.ts` (dry-run by default; production writes require `NODE_ENV=production` and `--allow-prod`).
