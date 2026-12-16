import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { registryRequestRedirect } from "@/lib/site-route-resolver";
import { readRedirectSnapshot, readGameIndexPaths } from "@/lib/site-route-snapshot";
import type { NextFetchEvent } from "next/server";
import { CACHE_TAG_HEADER, cacheTagsForPath, serializeCacheTags } from "@/lib/public-cache-tags";
import { CATALOG_FILTER_HEADER, isFilteredCatalogRequest } from "@/lib/catalog-filter-options";
import { REQUEST_PATHNAME_HEADER } from "@/lib/request-headers";
import { SEARCH_INDEXING_ENABLED } from "@/lib/site-config";
import { buildSecurityHeaders } from "@/lib/security/csp";
import { googleIndexHeader, isGooglePolicyHtmlPath } from "@/lib/seo/google-index-policy";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  createStatsGameRedirectResolver,
  loadStatsGameSlugRow,
  STATS_GAMES_PATH,
  statsGameSlugFromPath
} from "@/lib/stats-game-slug";
import { hasWikiIndexFilters, WIKI_FILTER_HEADER } from "@/lib/wiki-index-options";

const DEFAULT_CANONICAL_HOST = "bloxodes.com";

function resolveCanonicalHost() {
  const siteUrl = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;

  if (!siteUrl) return DEFAULT_CANONICAL_HOST;

  try {
    return new URL(siteUrl).hostname.toLowerCase();
  } catch {
    return DEFAULT_CANONICAL_HOST;
  }
}

const CANONICAL_HOST = resolveCanonicalHost();

function applySecurityHeaders(res: NextResponse, pathname: string, hostname: string) {
  for (const { key, value } of buildSecurityHeaders(pathname, undefined, {
    enableHsts: !isLocalHostname(hostname),
    useDevelopmentCsp: isLocalHostname(hostname)
  })) {
    res.headers.set(key, value);
  }

  const cacheTags = serializeCacheTags(cacheTagsForPath(pathname));
  if (cacheTags) {
    res.headers.set(CACHE_TAG_HEADER, cacheTags);
  }

  if (!SEARCH_INDEXING_ENABLED) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return res;
}

function isLocalHostname(hostname: string) {
  const normalized = hostname.trim().toLowerCase();
  if(process.env.GITHUB_ACTIONS==='true' && process.env.BLOXODES_MANAGED_QA==='true' && normalized==='bloxodes.test') return true;
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1" || normalized === "[::1]" || isDevelopmentTailscaleHostname(normalized);
}

function isDevelopmentTailscaleHostname(hostname: string) {
  if (process.env.NODE_ENV === "production") return false;
  if (hostname.endsWith(".ts.net")) return true;
  const octets = hostname.split(".").map(Number);
  return octets.length === 4 && octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127 && octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255);
}

function getRequestHostname(req: NextRequest) {
  const host =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    req.nextUrl.host;

  if (host.startsWith("[::1]")) return "[::1]";
  return host.split(":")[0].toLowerCase();
}

function redirectWithStatus(url: URL, status: 301 | 302 | 307 | 308 = 307) {
  return new NextResponse(null, {
    status,
    headers: {
      Location: url.toString()
    }
  });
}

function shouldRedirectToCanonicalHost(hostname: string) {
  if (hostname === CANONICAL_HOST) return false;
  if (isLocalHostname(hostname)) return false;
  if (hostname.endsWith(".localhost")) return false;
  return true;
}

function registryRedirectResponse(registry: NonNullable<ReturnType<typeof registryRequestRedirect>>, url: NextRequest['nextUrl'], hostname: string) {
  const target = new URL(registry.target, url);
  if (registry.query) {
    if (registry.origin === 'next.config') {
      // Next config redirects group duplicate keys and serialize with Node's
      // querystring encoding (spaces are %20, not URLSearchParams' +).
      const incoming = new URLSearchParams(registry.query);
      const encode = (value: string) => encodeURIComponent(value);
      const pairs: string[] = [];
      for (const key of new Set(incoming.keys())) {
        if (!target.searchParams.has(key)) for (const value of incoming.getAll(key)) pairs.push(`${encode(key)}=${encode(value)}`);
      }
      target.search = [target.search.slice(1), ...pairs].filter(Boolean).join('&');
    } else if (!target.search) target.search = registry.query;
  }
  // Next 16's middleware adapter requires an absolute Location.
  const response = redirectWithStatus(target, registry.code);
  return applySecurityHeaders(response, target.pathname, hostname);
}

// ISR pages must not redirect: Next 16.2 caches the redirect with a doubled,
// and later a missing, Location header. These redirects happen here instead.
const statsGameRedirects = createStatsGameRedirectResolver((slug) => loadStatsGameSlugRow(supabaseAdmin(), slug));

/** Page one of a paginated ISR list lives at the list's own URL. */
function pageOneRedirectPath(pathname: string): string | null {
  if (pathname === "/codes/page/1") return "/codes";
  if (pathname === "/games/roblox/page/1") return "/games/roblox";
  if (pathname === "/wiki/page/1") return "/wiki";
  const avatarCatalog = /^(\/catalog\/roblox-items-and-bundles(?:\/(?!filtered(?:\/|$))[^/]+(?:\/[^/]+)?)?)\/page\/1$/.exec(pathname);
  if (avatarCatalog) return avatarCatalog[1];
  const article = /^\/articles\/([^/]+)\/page\/1$/.exec(pathname);
  return article ? `/articles/${article[1]}` : null;
}

/**
 * A Roblox hub URL whose query changes the list. These requests are marked for the
 * rewrite in config/roblox-hub-rewrites.json, which renders them on the server, and
 * stay out of search. Every other hub URL gets the cached page.
 */
function isFilteredRobloxHub(url: NextRequest["nextUrl"]): boolean {
  return Boolean(url.search) && /^\/games\/roblox(?:\/page\/[1-9]\d*)?$/.test(url.pathname)
    && hasWikiIndexFilters(url.searchParams);
}

async function isrPageRedirect(url: NextRequest["nextUrl"], background?: (work: Promise<unknown>) => void): Promise<URL | null> {
  const pageOne = pageOneRedirectPath(url.pathname);
  const statsSlug = pageOne ? null : statsGameSlugFromPath(url.pathname);
  const statsTarget = statsSlug ? await statsGameRedirects.resolve(statsSlug, background) : null;
  const pathname = pageOne ?? (statsTarget ? `${STATS_GAMES_PATH}/${statsTarget}` : null);
  if (!pathname) return null;
  // Next 16's middleware adapter requires an absolute Location.
  const target = new URL(pathname, url);
  target.search = url.search;
  return target;
}

export async function proxy(req: NextRequest, event?: NextFetchEvent) {
  const url = req.nextUrl;
  const hostname = getRequestHostname(req);
  const hostRedirectNeeded = shouldRedirectToCanonicalHost(hostname);
  const background = event ? (work: Promise<unknown>) => event.waitUntil(work) : undefined;
  const snapshot = await readRedirectSnapshot(background);
  // Only root aliases participate in the old combined host/path correction.
  const registryChecked = /^\/[^/]+$/.test(url.pathname.replace(/\/+$/, '')) || url.pathname.toLowerCase().startsWith('/catalog/');
  let registry = registryChecked ? registryRequestRedirect(snapshot, url.pathname, url.search) : null;
  // These rules previously ran in Next's config redirect stage, before host correction.
  if (registry?.origin === 'next.config') return registryRedirectResponse(registry, url, hostname);
  // Root aliases previously combined the path and host correction in one 301.
  const legacyPath = registry?.rootAlias ? registry.target : null;
  const pathRedirectNeeded = Boolean(legacyPath && legacyPath !== url.pathname);

  if (hostRedirectNeeded || pathRedirectNeeded) {
    const redirectUrl = url.clone();
    if (hostRedirectNeeded) {
      redirectUrl.hostname = CANONICAL_HOST;
      redirectUrl.port = "";
    }
    if (legacyPath) {
      redirectUrl.pathname = legacyPath;
    }
    return applySecurityHeaders(redirectWithStatus(redirectUrl, hostRedirectNeeded ? 301 : registry!.code), redirectUrl.pathname, hostname);
  }

  if (!registryChecked) registry = registryRequestRedirect(snapshot, url.pathname, url.search);
  if (registry) return registryRedirectResponse(registry, url, hostname);

  const isrRedirect = await isrPageRedirect(url, background);
  if (isrRedirect) return applySecurityHeaders(redirectWithStatus(isrRedirect, 308), isrRedirect.pathname, hostname);

  // Cold HTML game pages briefly wait for publication evidence. Redirects never do.
  const gamePolicyPath = /^\/(?:games|wiki|maps|checklists|quizzes|tools|codes|catalog)\//.test(url.pathname);
  const waitForPolicy = isGooglePolicyHtmlPath(url.pathname) && gamePolicyPath;
  const gameIndexPaths = await readGameIndexPaths(background, waitForPolicy);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(REQUEST_PATHNAME_HEADER, url.pathname);
  // Only this proxy may set these marks, so a visitor can't open the private filtered routes.
  const filteredRobloxHub = isFilteredRobloxHub(url);
  if (filteredRobloxHub) requestHeaders.set(WIKI_FILTER_HEADER, "1");
  else requestHeaders.delete(WIKI_FILTER_HEADER);
  const filteredCatalog = isFilteredCatalogRequest(url);
  if (filteredCatalog.filtered) requestHeaders.set(CATALOG_FILTER_HEADER, "1");
  else requestHeaders.delete(CATALOG_FILTER_HEADER);

  const response = applySecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }), url.pathname, hostname);
  if ((filteredRobloxHub || filteredCatalog.noIndex) && !response.headers.has("X-Robots-Tag")) {
    response.headers.set("X-Robots-Tag", "noindex, follow");
  }
  // An existing all-engine robots header (private routes, indexing disabled) already covers Google.
  // Until the published game page list has loaded once (null), leave paths that
  // could be game pages open: a failed load must not hide them all from Google.
  const googleRobots = gameIndexPaths === null && gamePolicyPath
    ? null
    : googleIndexHeader(`${url.pathname}${url.search}`, gameIndexPaths ?? undefined);
  if (googleRobots && !response.headers.has("X-Robots-Tag")) {
    response.headers.set("X-Robots-Tag", googleRobots);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|favicon-16x16\\.png|favicon-32x32\\.png|favicon-48x48\\.png|android-chrome-192x192\\.png|android-chrome-512x512\\.png|apple-touch-icon\\.png|site\\.webmanifest|og-image\\.png|Bloxodes-dark\\.png|Bloxodes-light\\.png|Bloxodes\\.png|Bloxodes-dark\\.webp|Bloxodes-light\\.webp|bloxodes-mark\\.webp).*)"
  ]
};
