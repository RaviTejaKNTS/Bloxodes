# Franchise games

Last verified: 2026-12-15

Non-Roblox games: GTA, Red Dead, Minecraft, ARC Raiders, Mario Kart and whatever comes next. They share one set of `game_*` tables and one route system. Roblox content stays separate.

## Scheduled run (MacBook Pro, every second day)

The T3 schedule "Bloxodes wiki daily (Content Factory)" runs at 21:00 IST in the [Content Factory](roblox-wiki.md#content-factory). On the days the factory's `bin/wiki-turn` prints `other` (every second day from 2026-12-01, by IST date) it uses the `franchise-wiki-main` skill; the days between are [Roblox wiki](roblox-wiki.md#scheduled-run-macbook-pro-every-second-day) days:

1. Takes the lowest-Priority `Ready` row from the [Other Games Queue](../automation/notion-queues.md#other-games-queue) and sets it to `In progress`. The row's page holds the approved plan. The owner's `Ready` rows always come first.
   - **No `Ready` row:** the run finds one worthy non-Roblox game that Bloxodes doesn't cover yet, writes its plan into a new row the way an owner plan reads (identity, pages and URLs, sources, notes), marks it Added by `Agent` with Priority 900, sets it `In progress` and builds it in the same run. One game per run. Worthy means a popular game players search for now or soon (a recent release still in a store's top-sellers or most-played chart or above about 5,000 Steam players, a release in the next 30 days near the top of a most-wishlisted list with confirmed content, or a game that stays in the most-played charts, plus wikis, guides, Reddit or YouTube coverage of its items), at least 3 real collections with full rosters in its sources, official art, and no Bloxodes game row or queue row for it in any status. Competition from other sites is fine. If nothing qualifies it adds nothing, and if a self-found game ends up with fewer than 3 collections it publishes nothing for it. Owner rows skip these tests. The exact rules are in the factory's `franchise-wiki-main` skill (step 1b).
   - A self-found row left `In progress` for more than 12 hours was left by a run that stopped; the next run with no `Ready` row takes it back.
2. Builds the plan's wiki hubs and collections: a Luna builder gathers each page's data, images and source pages, a Haiku writer, run through the factory's `bin/haiku-write` as a plain API call, writes the copy from its prompt files and that research, and the main agent builds the page.
3. Publishes each game as a `game-wiki@1` bundle with `content:publish`: a production dry run, then the production apply. No managed development, PR or GitHub run.
4. Sets `Done`, or `Waiting for approval` when the plan has page types the factory doesn't build yet, and writes the Run report.

The factory builds hubs and collections only. Maps, quizzes, checklists, catalogs, codes and tools, and anything that needs code, still use the skills below, by hand.

Existing games (ARC Raiders and others) are updated by hand, not through the queue.

## Rules for every franchise page

Every franchise skill follows these. They're here once so the skills don't repeat them.

- **Resolve identity first:** namespace, `games.id`, editorial slug, `games.kind` and `parent_id`. Scope every query and write by namespace. No Roblox identifiers.
- **Keep scope explicit:** campaign, online service, expansion, mode, edition, platform and release generation. Never blend them, and don't call later-release content universal.
- **Spoilers:** keep late-story reveals out of titles, meta descriptions, intros, thumbnails and casual tips. Label necessary spoilers in the body.
- **Images:** every namespace root and every game needs a true landscape 16:9 `games.cover_image` and a separate square `games.hero_image`, from credited official key art, store art or real gameplay screenshots, hosted on Bloxodes media (`wiki-media.bloxodes.com` for R2 wiki uploads, `media.bloxodes.com` for Supabase Storage). Never pad portrait art. A wiki page can override its cover with `game_wiki_pages.cover_image`; tools use `game_tool_pages.thumb_url`. Quizzes, checklists, codes, catalogs and maps use their owning game's art, and collections use their first item image, or the game's cover when no item has one. Collection items need exact images; a gap is allowed only when no clean image exists, recorded item by item. `publish:game-pages` and the `franchise-wiki` publisher download every required image and reject missing, logo, broken or wrongly shaped ones before writing.
- **Same page as Roblox:** titles, headings, depth, layout and "no how to use this page" all follow [page standards](page-standards.md).

## Planning a new game

Start with `bloxodes-franchise-plan`. It decides whether the title is a single game or a franchise with several games, picks the useful page types, and checks the registry and routes. Put the final plan in the Other Games Queue row, then set it to `Ready`. A `Planning` row is never taken by the scheduled run, including its self-found step.

## Routes

Every game uses page-type URLs: franchise hub `/games/<namespace>`, game wiki `/wiki/<game-slug>`, collections `/wiki/<game-slug>/<collection-slug>`, and `/maps|checklists|quizzes/<slug>`, `/codes/<game-slug>`, `/tools|catalog/<namespace>-<slug>`, and `/articles/<slug>`. Full rules and how the routes find a page are in [URLs](urls.md#other-games).

Every game is handled the same way from its data: menus, sidebar links, `/games` cards, the home page games section, collection pages, progress, checklists, related links, search, comments, the feed, sitemaps and cache refresh. Only tools, calculators and interactive maps have their own engines. Don't add code for a single game.

The game bar under the header finds a page's game through `site_routes.game_id`, then shows that game's short title and artwork, one link per page type it has and the Tools menu. Articles links to the game's article list. Franchise pages get no bar. The header and More drawer never change. Publishing purges the `top-nav` Cloudflare tag so the bar picks up new page types.

Prefer the page's stored `canonical_path`. For a page that doesn't exist yet, `expected_game_page_path` gives the right URL; `content:publish` and `publish:game-pages` use it.

## Data

- `games` is the registry. `kind` is `franchise` or `game`. A child game sets `parent_id`. `namespace` is the root URL slug. Additive metadata columns hold timeline ordering (`initial_release_date`, `release_year`, `story_order`, `timeline_summary`), classification (`genres_json`, `age_ratings_json`, `pricing_model`), links and external IDs (`store_links_json`, `social_links_json`, `external_ids_json`), and player specs (`multiplayer_json`, `playtime_json`, `system_requirements_json`).

| Page type | Tables |
| --- | --- |
| Wiki | `game_wiki_pages` (also holds franchise `play_order_md`, `faq_json`, `timeline_entries_json`) |
| Platform ratings | `game_platform_ratings` (service-only, public reads through `game_platform_ratings_view`; official API scores per game and platform) |
| Collections | `game_collection_pages`, immutable `game_collection_datasets` and `game_collection_items`, progress in `game_collection_progress` |
| Maps | `game_map_pages` (credited art, verified pins, `faq_json`) |
| Quizzes | `game_quiz_pages`, account history in `game_quiz_progress` |
| Catalogs | `game_catalog_pages` (named columns and rows, `faq_json`) |
| Checklists | `game_checklist_pages`, `game_checklist_items`, progress in `user_checklist_progress` with `<namespace>:<slug>` keys |
| Codes | `game_code_pages`, `game_codes` |
| Tools | `game_tool_pages` |
| Articles | `game_article_pages` (see [articles](articles.md#articles-for-other-games)) |

RLS is on and only the service role reads tables directly. Public reads go through published views. Collection media uses the same R2 bucket as Roblox.

Live counts on 2026-10-19: 30 visible hubs and 405 visible collections (GTA 18/291, Red Dead 6/60, Minecraft 3/48, ARC Raiders 1/0, Mario Kart 2/6). Plus nine GTA maps, four GTA checklists, 13 Minecraft tools and one Mario Kart quiz.

## Skills

| Work | Skill |
| --- | --- |
| Plan | `bloxodes-franchise-plan` |
| Wiki hub | `bloxodes-franchise-wiki-workflow-runner` (+ research, writing, suggestions) |
| Collections | `bloxodes-franchise-game-collection-workflow-runner` (+ suggestions, research, data, images, writing, refresh) |
| Maps, quizzes, catalogs, checklists | `bloxodes-franchise-reference-pages` |
| Codes | `bloxodes-franchise-codes` |
| Tools | `bloxodes-franchise-tools` |

## Publishing

- **Articles:** `npm run content:publish` with a `game-article@1` bundle ([articles](articles.md#articles-for-other-games)). It never creates a game, so publish the hub first.
- **Wiki bundles (hubs and collections):** `npm run content:publish -- <abs-bundle>` with a `game-wiki@1` bundle (`contracts/game-wiki/v1/README.md`). It dry-runs against production by default, writes with `--target production --apply --allow-prod` (`--target managed-dev --apply` is a manual opt-in), and uses the same production guard as Roblox ([publishing](roblox-wiki.md#publishing)). Each target resolves its own game and page rows by namespace and slug, so development and production IDs don't need to match, and existing page UUIDs are kept. Cover and hero art, and item images, upload to R2 through the command. New games need no code. Dry runs and applies reject links in the retired `/<namespace>/wiki/...` style anywhere in the copy, naming the field and link. `content:status -- --namespace <ns> --game <slug>` shows what exists.
- `publish:game-pages` (`scripts/games/publish-game-pages.ts`) validates a whole typed batch and rolls it back unless `--apply`. It uses the `game-pages` publisher on GitHub.
- `sync:shared-game-collection-runtime` (the `franchise-collection` publisher) also publishes single collections. Export an existing one with `npm run export:shared-game-collection-workspace -- --namespace <slug>`. New images get `<namespace>/<game>/<collection>/<item>-<hash>` keys; an unchanged item keeps its stored key.
- Hubs use the `franchise-wiki` publisher.
- Stage new game identities and hubs before their collections or quizzes. Shared page payloads need stable page UUIDs: choose them before first staging, or read and keep the existing IDs. A missing ID can fail the route ownership guard.
- Fully imaged collections are checked with `--require-images`. A missing item image needs an exact per-item accepted-gap record in the bundle's `images.json`.
- Events of type `game_content` refresh pages, namespace cache tags, search, sitemaps and the feed.

## Page type rules

- **Maps:** `image-pins` maps use the same full-screen viewer as the GTA maps (`InteractiveImageMap`): one layer per marker category, search, zoom, pin details and guide links, with the page copy, map credit, FAQ and comments below in the shared map guide layout. The nine GTA maps keep their registered `gta-layered` and `gta5` engines and frozen snapshots. The snapshot guard accepts each original snapshot and its exact reviewed canonical-link version. Migration `20261102230000` adds those nine hashes before the stored-link repair in `20261103000000`; it also rewrites only exact approved old map data by GTA namespace and map slug, so differing development UUIDs do not skip the repair. Already-canonical snapshots are unchanged. It does not relax the renderer or full-data hash checks. Geometry, assets, prose and other snapshot changes still need a reviewed migration. New simple maps use `image-pins`.
- **Catalogs:** the default body is a table. An interactive catalog needs code.
- **Tools:** a new calculator needs a registered `tool_key` and checked client code. `resource-cost` is the one generic calculator. Minecraft calculators keep their own rules and publisher.
- **Codes:** a code in `check` status stays hidden. Codes are verified from the game's own sources. There's no automatic refresh for non-Roblox codes.
- **Checklists:** same scope rules as Roblox. See [standalone checklist scope](engagement.md#standalone-checklist-scope).

## Known issues

- Managed development has 25 `games` rows whose IDs differ from production (the GTA, Red Dead and Minecraft roots were aligned on 2026-10-19). `publish:game-pages` on the GitHub path needs matching IDs, so the first update to one of those games fails in CI staging until its development ID is aligned. `content:publish` isn't affected.
- `game_catalog_pages`, `game_code_pages` and `game_codes` have no production rows yet. The tables, skills and publishers exist, but nothing is published.
- `apps/web/src/data/gta-maps/*.json` and `gta5-map-*.json` are only importer inputs and test fixtures now. The live maps read `game_map_pages`. Importer navigation and guide links use canonical page-type URLs; static `/gta/maps/` asset paths stay unchanged.
