// Pure filter rules shared by proxy.ts and the catalog pages. Don't import database or
// server modules here: the proxy loads this file on every request.

/** Set by the proxy on filtered catalog requests. See config/catalog-filter-rewrites.json. */
export const CATALOG_FILTER_HEADER = "x-bloxodes-catalog-filter";

const AVATAR_CATALOG_PATH = "/catalog/roblox-items-and-bundles";
const DICTIONARY_PATH = "/catalog/roblox-dictionary";
const MUSIC_CHARTS_ROUTE = /^\/catalog\/roblox-music-ids\/charts(?:\/page\/[1-9]\d*)?$/;

// Option values that change the avatar catalog list. The defaults ("featured" and "all") are left
// out. catalog-filter-options.test.ts keeps them equal to the options in roblox-avatar-catalog.ts.
export const AVATAR_CATALOG_FILTER_VALUES = {
  sort: ["popular", "newest", "updated", "price-low", "price-high"],
  sale: ["free", "paid", "on-sale", "off-sale", "limited", "resale"],
  creator: ["roblox", "creators", "verified"]
} as const;

export const DICTIONARY_CATEGORY_KEYS = [
  "chat-and-social",
  "gameplay",
  "accounts-and-safety",
  "avatars-and-marketplace",
  "creator-and-studio",
  "classic-roblox"
] as const;

export type NormalizedDictionaryFilters = {
  query: string;
  category: string | null;
  status: "current" | "legacy" | null;
  letter: string | null;
};

/** The dictionary page and the proxy both use this, so they always agree on what counts as a filter. */
export function normalizeDictionaryFilters(read: (key: "q" | "category" | "status" | "letter") => string): NormalizedDictionaryFilters {
  const category = read("category");
  const status = read("status");
  const letter = read("letter").toUpperCase();
  return {
    query: read("q").trim().slice(0, 100),
    category: (DICTIONARY_CATEGORY_KEYS as readonly string[]).includes(category) ? category : null,
    status: status === "current" || status === "legacy" ? status : null,
    letter: letter === "#" || /^[A-Z]$/.test(letter) ? letter : null
  };
}

// URLSearchParams.get returns the first value of a repeated key, as the pages do.

export function hasAvatarCatalogFilters(searchParams: URLSearchParams): boolean {
  if (searchParams.get("q")?.trim()) return true;
  return (["sort", "sale", "creator"] as const).some((key) =>
    (AVATAR_CATALOG_FILTER_VALUES[key] as readonly string[]).includes(searchParams.get(key) ?? "")
  );
}

export function hasRobloxDictionaryFilters(searchParams: URLSearchParams): boolean {
  const filters = normalizeDictionaryFilters((key) => searchParams.get(key) ?? "");
  return Boolean(filters.query || filters.category || filters.status || filters.letter);
}

/** Weekly is the default chart, so only the other two ranges need the filtered route. */
export function hasMusicChartsRangeFilter(searchParams: URLSearchParams): boolean {
  const range = searchParams.get("range")?.toLowerCase();
  return range === "monthly" || range === "yearly";
}

/**
 * Whether a catalog URL's query changes the page. These requests are marked for the rewrites in
 * config/catalog-filter-rewrites.json and stay out of search. Every other URL gets the cached page.
 */
export function isFilteredCatalogRequest(url: Pick<URL, "pathname" | "search" | "searchParams">): { filtered: boolean; noIndex: boolean } {
  const filtered = Boolean(url.search) && matchesCatalogFilter(url.pathname.replace(/\/+$/, ""), url.searchParams);
  return { filtered, noIndex: filtered };
}

function matchesCatalogFilter(pathname: string, searchParams: URLSearchParams): boolean {
  if (pathname === AVATAR_CATALOG_PATH || pathname.startsWith(`${AVATAR_CATALOG_PATH}/`)) {
    const [firstSegment] = pathname.slice(AVATAR_CATALOG_PATH.length + 1).split("/");
    return firstSegment !== "filtered" && hasAvatarCatalogFilters(searchParams);
  }
  if (pathname === DICTIONARY_PATH) return hasRobloxDictionaryFilters(searchParams);
  return MUSIC_CHARTS_ROUTE.test(pathname) && hasMusicChartsRangeFilter(searchParams);
}
