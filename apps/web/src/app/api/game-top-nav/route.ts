import { NextResponse } from "next/server";
import { getGameTopNavContext } from "@/lib/game-top-nav";
import { CACHE_TAG_HEADER, cacheTagsForPath, serializeCacheTags } from "@/lib/public-cache-tags";

export const revalidate = 21600;

// Publishing anything that can change these links purges the top-nav tag, so
// the edge keeps a bar for 6 hours.
const TOP_NAV_CACHE_CONTROL = "public, max-age=60, s-maxage=21600, stale-while-revalidate=3600";
// Failed reads throw and return an uncached 503 below, so null means the page has no
// bar. Keep it short anyway, so a page that gains a bar shows it soon.
const EMPTY_TOP_NAV_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600";

/**
 * Not every tag of the page belongs here: stats and catalog refreshes purge
 * their pages many times a day and never change a game's links.
 */
function topNavCacheTags(path: string | null) {
  const pageTags = path ? cacheTagsForPath(path).filter((tag) => tag === "site" || tag.startsWith("page:")) : [];
  return serializeCacheTags(["top-nav", ...pageTags]);
}

function responseHeaders(path: string | null, hasNav: boolean) {
  const tags = topNavCacheTags(path);
  const headers = new Headers({
    "Cache-Control": hasNav ? TOP_NAV_CACHE_CONTROL : EMPTY_TOP_NAV_CACHE_CONTROL
  });
  if (tags) headers.set(CACHE_TAG_HEADER, tags);
  return headers;
}

function normalizePath(value: string | null): string | null {
  const normalized = (value ?? "").trim();
  if (!normalized || normalized.length > 500 || !normalized.startsWith("/")) return null;
  return normalized;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const path = normalizePath(url.searchParams.get("path"));
  if (!path) {
    return NextResponse.json({ gameNav: null, catalogNav: null }, { headers: responseHeaders(null, false) });
  }

  try {
    const gameNav = await getGameTopNavContext(path);
    return NextResponse.json(
      { gameNav, catalogNav: null },
      {
        headers: responseHeaders(path, Boolean(gameNav))
      }
    );
  } catch (error) {
    console.error("Failed to load game top nav", error);
    // Never cache a failed lookup as "this page has no bar".
    return NextResponse.json({ gameNav: null, catalogNav: null }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
