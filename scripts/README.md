# Scripts Overview

The `scripts/` folder is organized by task area so it's easier to find the right tool quickly.

- `ads/`: Mediavine ad-stream DOM, browser, and house-ad audits
- `articles/`: Notion article and game-article queue CLIs, related-page/overlap lookups, link-repair helpers, and editorial inventory utilities used by Content Factory
- `automation/`: Cloudflare emergency cache toggle, manual cache warming, HTML size audit, and revalidation event enqueueing
- `catalog/`: Roblox catalog item discovery, enrichment, free items, promo rewards, membership-date refresh, catalog page seeding, and game-specific ID source sync
- `ci/`: GitHub PR scope, CI-only read data server and fixtures, migration/schema checks, selected content publication, and managed QA helpers
- `codes/`: homelab codes discovery, Content Factory context/publish CLIs, VPS codes refresh (`update-codes.ts`), and `upsert-code-page.ts`
- `collections/`: v2 dataset audit/check and immutable Roblox wiki/collection runtime sync
- `comments/`: comment moderation helpers (`comments:hide-links`)
- `content/`: `content:publish` (`roblox-wiki-cli.ts`), bundle publishers (`roblox-wiki`, `game-wiki`, `article`, `game-article`, `stats-report`, `article-links`), public-copy/media/link checks, article image uploader, and `import-content-final.ts` / `import-tool-finals.ts`
- `decal-ids/`: decal discovery, candidate import, verification, reranking, and guarded refresh runner
- `dev/`: worktree setup, env contract/doctor, migration integrity, managed-dev readiness, and local dev server starters
- `events/`: Roblox virtual events collector (`collect-roblox-virtual-events.ts`)
- `franchise/`: franchise wiki hub and collection runtime publishers
- `games/`: shared non-Roblox `game-pages` publisher (`publish-game-pages.ts`)
- `items/`: Roblox Marketplace item stats tiers, hourly/daily stats, resale history, index rebuild, and audit
- `minecraft/`: Minecraft tools publisher (`publish-minecraft-tools.ts`)
- `music/`: Roblox top-songs and curated music ID collectors and reranker
- `ops/`: production schema/Edge Function releases, VPS stats-worker scripts/crontabs/boot recovery, homelab automation runtime installer/systemd units, site-health monitor, managed-dev dataset pruning, and platform sync check
- `puzzles/`: daily puzzle answer sync and audit
- `quality/`: site SEO/route/sitemap/smoke audit, published URL verifier, published content validator, and Playwright markdown reporter
- `reports/`: monthly Roblox stats report data builder, chart generator, assembler, and validator
- `routes/`: `site_routes` report, cold-start redirect check, and route-parity test fixtures
- `shared/`: helpers shared across multiple scripts (env loading, R2 client, publication guards, network retries, revalidation, locks)
- `universes/`: Roblox universe stats refresh, priority discovery, enrichment, game passes, badges, hourly ranks, daily rollup, pruning, platform stats, and audit

Prefer the `package.json` scripts when available so command names stay stable.

Environment loading:

- Shared script env loading lives in `scripts/shared/load-env.ts` with profiles and overlays in `env/config.json`.
- Workstation scripts load `managed-dev` by default; `production-preview` is explicit, `production`/`test`/CI use `process-only`, and process env always wins.
- Content Factory commands (`content:*`, `collect:article-images`, `codes:context`, `codes:publish`) default to `production-preview`.
- See `bloxodes-docs/environment.md` for full details.
