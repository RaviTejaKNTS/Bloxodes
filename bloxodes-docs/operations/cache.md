# Cache

Last verified: 2026-12-16

How a database change becomes a fresh public page.

```text
content or data write
  -> revalidation_events (database triggers or explicit events)
  -> VPS cron, every minute: public.invoke_revalidation_worker()
  -> Edge Function `revalidate`
  -> https://bloxodes.com/api/revalidate (secret protected)
  -> Next path/tag revalidation + Cloudflare tag purge
  -> cache_warm_events
  -> VPS cron, every minute: public.invoke_cache_warm_worker()
  -> Edge Function `cache-warm` fetches the public URLs
```

Revalidation and warming are separate on purpose, so a big stats purge doesn't wait on hundreds of page fetches. Successful rows are removed from both queues; worker runs are logged in `revalidation_worker_runs` and `cache_warm_worker_runs`. Each worker run marks runs still `running` after an hour as `failed` ("Abandoned: ..."), since a run stopped mid-batch never records its result. A cache-warm run with dropped paths (404, or out of retries) lists up to 20 of them with their reason in `error`, even when the run's status is `success`; watch `dropped_count`, not just status.

## Where things live

| Piece | Location |
| --- | --- |
| Queue tables and worker functions | Supabase migrations |
| Edge Functions | `supabase/functions/revalidate`, `supabase/functions/cache-warm` |
| Event to path and tag mapping | `apps/web/src/app/api/revalidate/route.ts`, `apps/web/src/lib/public-cache-tags.ts` |
| Scheduler | `ravitejaknts` crontab on the VPS |

The Edge Function forwards event types it doesn't know, so new content types only need mapping in the web app.

Stats chart APIs are the one origin exception: the platform player and visit-share charts keep each result in the web process for 5 minutes and share one query between concurrent requests (`apps/web/src/lib/stats-chart-cache.ts`). See [stats](../content/stats.md). Don't add `unstable_cache` for other public reads.

**Data errors are never served as pages.** A public page reader throws when a database or required dataset read fails. It never turns the failure into null, an empty main list or `notFound()`, so Next ISR keeps the last good render and a first render returns an uncached 500. Null means a successful read found no published row; valid past-end pagination still returns its 404. Optional navigation, related content and image enrichment may fail on their own when they can't decide whether the page exists. Builds don't fall back to empty lists either: a build that can't read data fails instead of shipping an empty page. Sitemaps and `/feed.xml` return 503 with `cache-control: no-store` and `Retry-After: 60` on a data error. `apps/web/src/lib/__tests__/data-error-policy.test.ts` scans server code for an error turned into null or an empty list; each allowed exception is listed there with its reason. Cloudflare never stores 4xx/5xx either; see [Cloudflare](../infrastructure/cloudflare.md#caching).

**Pages with a URL parameter need `generateStaticParams` to be cached.** A page under `[slug]`, `[...slug]` or similar that sets `revalidate` must also export `generateStaticParams` (an empty list is enough) or set `dynamic = "force-static"`. Without it, Next renders the page on every request and sends `private, no-store`, so Cloudflare bypasses it too, and nothing warns. `/stats/games/[slug]`, `/maps/[slug]`, `/games/[slug]`, `/puzzles/[slug]/[date]` and `/wiki/[slug]/[collection]/page/[page]` were uncached this way until 2026-11-28. `apps/web/src/lib/__tests__/dynamic-route-isr-contract.test.ts` fails a PR that adds such a page; it skips pages that read `searchParams` or set `force-dynamic`, which are dynamic on purpose, and it only checks the page file, so a layout or helper that forces dynamic rendering isn't caught. The `(site)` layout sets `revalidate = 3600`, so no page under it regenerates less often than hourly. Next can't invalidate the pages under a concrete URL (`revalidatePath("/puzzles/x", "layout")` doesn't reach `/puzzles/x/<date>`); only a route pattern works. The pattern includes the route group: `/(site)/wiki/[slug]/[collection]/page/[page]`, not `/wiki/...`. `applyRevalidation` in `apps/web/src/app/api/revalidate/route.ts` adds `/(site)` to any pattern that doesn't start with a group. It also maps a pattern that mixes a real value with a placeholder (`/articles/games/gta-6/page/[page]`) onto its route template (`/articles/games/[slug]/page/[page]`), because Next matches only exact templates; a new pattern of that kind needs its template in the list in `getRouteTemplates()`. `apps/web/src/lib/__tests__/revalidate-route-patterns.test.ts` checks that every pattern sent for the events it covers names a real `page.tsx`; add a case when you add a new kind of event. Until 2026-11-29 the article, list-page and music, decal and free-items catalog patterns lacked the group, so Next refreshed none of those pages on publish; they caught up within their `revalidate` time. So a wiki collection or `game_content` event with collections marks every wiki list page from page 2 on stale, and a puzzle page event marks every dated puzzle archive stale. Nothing rebuilds at once: each of those URLs renders again, while its visitor waits, on its next request that reaches the origin, so a burst of requests across many of them right after a publish is extra load. Cloudflare copies are cleared by their `wiki-collection:` and `puzzle:` tags.

Generated catalog covers (`/catalog-image/<code>.png`) have no origin cache: the route renders on every miss and sends `Cache-Control: public, max-age=3600, s-maxage=21600` plus its catalog page's `Cache-Tag`, so Cloudflare keeps the PNG for 6 hours and a catalog purge clears it with the page. Errors and 404s are `no-store`.

Redirects are the other in-process cache (`apps/web/src/lib/site-route-snapshot.ts`). Each server process holds a copy of the `site_route_redirects` rows plus the live and gone paths under a prefix rule:

- The first request in a fresh process waits for one shared load, at most 10 seconds (two parallel rounds: the row count and prefix rules, then every page of rows). If it fails or times out, that request continues without redirects, and the next requests retry after 2, 4, 8, 16, then every 30 seconds.
- Once loaded, requests use the copy and a background refresh runs every 5 minutes (15-second limit). A failed refresh keeps the last copy.
- `/api/revalidate` doesn't clear it. Route changes show up after the next refresh.
- The same file holds a second copy, the list of published non-Roblox game pages that Google may index ([Google index policy](seo-indexing.md#google-index-policy)). It has the same refresh timing and its own 15-second limit, and redirects never wait for it. It reads each page type's published pages, then every live `site_routes` row of that type in pages of 500, and keeps a page only when both agree. Don't filter by a list of paths: the paths go in the URL, and the gateway rejects URLs over about 8 KB with HTTP 414. That's what kept this list from loading, and every game page noindex for Google, from at least 2026-11-25 to 2026-11-29.
- Failures log `[site-routes] Redirect snapshot refresh failed` or `[site-routes] Game index policy refresh failed`, with the reason when it's one of ours (such as the HTTP status). Transport errors are never logged, as they can contain credentials.

A catalog date change for a music, decal or avatar descendant page revalidates that page and the catalog sitemaps. Every descendant response, including its pagination and query variants, carries its exact `catalog:<descendant-slug>` tag as well as its parent and scope tags, and a scoped membership event purges only that exact tag and the sitemap tags, never the parent family. Music charts are the exception to "exact": `/catalog/roblox-music-ids/charts` serves every range through one path and the proxy tags by path only, so chart responses and their pagination carry all three weekly, monthly and yearly tags, and any period event purges every chart range. Item writes keep their own cache events for metadata and ordering.

After its Cloudflare purge has finished and its response is sent, each `/api/revalidate` call also checks pending IndexNow URLs (`apps/web/src/lib/indexnow-publication.ts`), whatever events it carried. It takes at most 100, least recently checked first, fetches 5 at a time with a 500 ms limit each, and stops after 20 seconds. A URL that fails its check waits 1 minute, then 2, 4 and so on up to 6 hours before the next try. There is no separate timer or worker. See [SEO and indexing](seo-indexing.md#indexing-apis).

Every non-Roblox page change uses the `game_content` event. One resolver works out the affected pages from stored route ownership (the page, its old URLs, its game's hub, collection pagination and the relevant index pages), the same for every game.

## Runtime variables

- Edge Function: `REVALIDATE_ENDPOINT`, `REVALIDATE_SECRET`, batch and delay controls, service role.
- Web: the same `REVALIDATE_SECRET`, Cloudflare zone and token, purge and warm controls.

Publishers in `publish-content.yml` call `/api/revalidate` directly for their exact pages before checking them live, so a release doesn't wait behind the queue. After a production web deploy passes its live smoke check, `dokploy-production-deploy.yml` also warms up to 50 core hubs and recent pages (`scripts/automation/warm-cloudflare-cache.mjs`, `post-deploy` mode, 90-second budget, soft-fail).

## Rules for new public content

Every public page family needs metadata, canonical and JSON-LD, pagination, search, sitemap, feed where it fits, revalidation mapping, Cloudflare tags, and mobile or extension payloads where they apply.
