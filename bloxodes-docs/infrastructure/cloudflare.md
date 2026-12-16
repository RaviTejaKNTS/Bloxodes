# Cloudflare and media

Last verified: 2026-12-16

Cloudflare proxies every public hostname and is the long-lived HTML cache. R2 stores wiki collection images.

## Hostnames

| Host | Points to |
| --- | --- |
| `bloxodes.com`, `www` | The website. |
| `database.bloxodes.com` | Supabase API (Kong). |
| `studio.bloxodes.com` | Supabase Studio, behind basic auth. |
| `media.bloxodes.com` | Public media: Supabase Storage bucket `bloxodes-media`. `/wiki/*` permanently redirects to `wiki-media.bloxodes.com`. `/robots.txt` is an allow-all text file from Kong (see [database](../data/supabase.md#production)). |
| `wiki-media.bloxodes.com` | R2 custom domain for bucket `bloxodes-wiki` (wiki hub and collection images, plus allow-all `/robots.txt`). No Worker. |

Old `bloxodesdb.ravitejaknts.com` and `bloxodesstudio.ravitejaknts.com` still answer. Don't use them in code or docs.

## Caching

- Only anonymous, successful public HTML is cached. APIs (except `/api/game-top-nav`, `/api/stats/games/*` and `/api/mobile/stats/games/*`), auth, account and mutation paths bypass the cache.
- Public pages send `cache-control: s-maxage=3600, stale-while-revalidate=31532400`. Next sends the same header on a 404, so Cloudflare must not follow it for errors.
- **Error pages and redirects are never stored.** Every cache rule ("Bloxodes public HTML cache", "Bloxodes game top nav API cache", "Bloxodes stats game API cache" and the emergency rule) sets Edge TTL status code TTLs 400–499 and 500–599 to `-1` (no store). "Bloxodes public HTML cache" and "Bloxodes stats game API cache" also set 300–399 to `-1` so Cloudflare never caches 3xx redirects (added 2026-12-14 after Next 16.2 ISR served a 308 without a `Location` header). The live public HTML and API rules follow the origin header (`respect_origin`) for 2xx; the emergency rule overrides it (fixed 2xx TTL, 3xx not stored). Search engines, Bing first, drop a page that returns an error, and a stored error keeps being served after the site recovers. Set on 2026-11-09 after cached 404s hit published wiki pages on Nov 1–4. If you change a cache rule, keep these entries. The homelab health check (`scripts/ops/site-health-monitor.mjs`) requests made-up URLs every 5 minutes and opens an `[error-page-cache]` GitHub issue if Cloudflare serves one from cache.
- **React Server Components requests are never stored without their cache-buster.** Next sends in-site navigation as `RSC: 1` plus `?_rsc=<code>`, and the response is `text/x-component`, not HTML. Cloudflare ignores `Vary`, so a request with the header and no `_rsc` would be stored under the page's own key and served to every visitor. The public HTML rule and the emergency rule skip the cache for that case (`not (any(http.request.headers["rsc"][*] == "1") and not any(http.request.uri.args.names[*] == "_rsc"))`). Keep that clause if you change either rule. To clear a page that got stored this way, purge its `page:<path>` tag; a URL purge doesn't clear it.
- **Pages that read `searchParams` are cached for 5 minutes.** Next renders them on every request and sends `private, no-store`. Rule "Bloxodes searchParams pages 5 minute cache" (ref `bloxodes_stats_games_short_cache`) overrides that for `/stats/games`, `/stats/creators`, `/stats/items` and everything under it, `/catalog/roblox-items-and-bundles` and everything under it, and `/catalog/roblox-dictionary`: 2xx for 300 seconds, 3xx not stored, errors never stored, same `RSC` guard, browser header unchanged. Every query (`?sort=`, `?page=`, `?q=`) is its own cache entry, so these pages can be up to 5 minutes behind the database. The old avatar catalog paths (which redirect) still bypass the cache. Once the catalog ISR changes for `/catalog/roblox-items-and-bundles` and `/catalog/roblox-dictionary` are deployed live, scope those two paths in this rule to `len(http.request.uri.query) > 0` so clean catalog pages use their full 6-hour / 24-hour ISR TTL from `bloxodes_public_html_cache`. To cache another `searchParams` page, add its path to this rule.
- **Stats game APIs are edge-cached by origin headers.** Rule "Bloxodes stats game API cache" (ref `bloxodes_stats_game_api_cache`) caches `GET`/`HEAD` responses for `/api/stats/games/*` and `/api/mobile/stats/games/*` with `respect_origin` (60s–300s) and `status_code_ttl = -1` for 3xx, 4xx and 5xx.
- Pages carry cache tags from `apps/web/src/lib/public-cache-tags.ts`. Content changes purge by tag. See [cache](../operations/cache.md).
- Deploys purge the changed tags. Changes to the shared site shell (layout, `globals.css`, `next.config.js`, `apps/web/src/config/*`, `Site*`, consent and `ui` components, `PublicSiteProviders.tsx`) also purge the `site` tag, which every page has. A full purge needs an explicit workflow input.
- Keep Rocket Loader and script deferral off; they break the ad script.

## Query strings

Rule "Bloxodes strip query strings from cacheable HTML" (phase `http_request_transform`, set in the dashboard) removes the query string from public HTML requests before the cache and the origin. Every link ending (`?utm_source=`, `?fbclid=`, a client-side `?q=` or `?sort=`, and the `?_rsc=` links Bing crawls without the `RSC` header) shares the clean page's cached copy. The browser still shows the full URL, so client components read it with `useSearchParams()`.

- It skips any request with an `RSC` header, so in-site navigation keeps its `_rsc` key.
- It skips paths whose server pages read `searchParams`: `/catalog/roblox-{accessories,animations,avatar-items,body-parts,clothing,emotes,items-and-bundles,makeup,dictionary}`, `/catalog/roblox-music-ids/charts`, `/stats/games`, `/stats/items`, `/stats/creators`, `/games/roblox`, `/games/roblox/`, and `/games/roblox/page/` (moved from `/wiki` and `/wiki/page/`). It also skips the paths the cache rule bypasses (`/api`, `/auth`, `/account`, `/login`, `/admin`, `/dashboard`, `/_next/`, `/cdn-cgi/`).
- A page whose server output starts depending on the query needs its path added to the rule and to `apps/web/src/lib/__tests__/cloudflare-query-strip-contract.test.ts`. That test only catches a `page.tsx` that names `searchParams` directly. A page that passes its props to a helper which reads the query, a layout, a route handler or new proxy logic isn't caught, so check those by hand in review.
- Redirects from stripped paths drop the incoming query, so an old link's tracking tags don't reach the new page.

## Emergency cache

`npm run cloudflare:emergency-cache:*` uses the operator token in `.envs/infrastructure/cloudflare.env`. The emergency HTML rule stays off unless the origin or database is down.

## Wiki media (R2)

- Collection and hub images live in R2 bucket `bloxodes-wiki`.
- The bucket's R2 custom domain `wiki-media.bloxodes.com` serves them at `https://wiki-media.bloxodes.com/<key>` (bucket root is the host root), along with an allow-all `robots.txt` (`cache-control: public, max-age=3600`, `content-type: text/plain; charset=utf-8`). No Worker runs, so image views don't count toward the Workers Free daily limit (100,000 requests). Image objects carry `cache-control: public, max-age=31536000, immutable` from `scripts/shared/r2-client.ts`, and Cloudflare caches them at the edge.
- Old links `media.bloxodes.com/wiki/*` get a 301 from the zone redirect rule "Wiki media to R2 domain" (phase `http_request_dynamic_redirect`) to `https://wiki-media.bloxodes.com/*`. No Worker route is left on the zone. Code builds only the new host (`apps/web/src/lib/wiki-media.ts`). Publishers accept old-prefix URLs and store the new host, and the web app's database client rewrites old-prefix URLs it reads.
- Don't serve public media through a Worker. The account is on Workers Free, every view would count, and going over the daily limit breaks images with HTTP 429 `error code: 1027` until midnight UTC.
- Uploads use the S3 API with `WIKI_R2_ENDPOINT`, `WIKI_R2_ACCESS_KEY_ID`, `WIKI_R2_SECRET_ACCESS_KEY` and `WIKI_R2_BUCKET` (`scripts/shared/r2-client.ts`). GitHub publication jobs have these.
- Keys are immutable. A new image means a new key in a new dataset revision.

## Known issues

- `CLOUDFLARE_API_TOKEN` only purges cache. `CLOUDFLARE_BLOXODES_API` (an account token, verify with `/accounts/<id>/tokens/verify`) reads zone analytics, settings, DNS and rulesets and can edit cache rules, redirect rules and Worker routes. It can't manage R2 custom domains or read Worker analytics. Its IP allow-list only accepts the VPS over IPv4: SSH to the VPS and run `curl -4` there, passing the header over stdin.
