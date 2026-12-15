import "server-only";
import { publicContentCache } from "./public-content-cache";
import { listPublishedWikiPages, type WikiListEntry } from "./wiki";
import { listPublishedWikiCollectionPages } from "./wiki-collections";
import { listGameCollectionImageUrls } from "./game-collection-images";
import { resolveWikiCardImage } from "./wiki-images";
import { getStatsPlatformPage } from "./stats";
import { supabaseAdmin } from "./supabase";
import { selectWikiIndexPages, wikiIndexOptions, WIKI_PAGE_SIZE } from "./wiki-index-options";

export const WIKI_DIRECTORY_PAGE_SIZE = 21;

export type AllWikiCardEntry = {
  id: string;
  href: string;
  title: string;
  gameLabel: string;
  image: string | null;
  updatedAt: string | null;
};

type GameRootRow = {
  id: string;
  namespace: string;
  parent_id: string | null;
  title: string;
  cover_image: string | null;
  hero_image: string | null;
};

type GameWikiRow = {
  id: string;
  game_id: string;
  namespace: string;
  title: string;
  canonical_path: string;
  cover_image: string | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
};

function timestampOf(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

async function fetchPublishedNonRobloxWikis(): Promise<AllWikiCardEntry[]> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const games: GameRootRow[] = [];

  for (let offset = 0;; offset += 500) {
    const { data, error } = await db
      .from("games")
      .select("id,namespace,parent_id,title,cover_image,hero_image")
      .eq("is_published", true)
      .or(`published_at.is.null,published_at.lte.${now}`)
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    games.push(...((data ?? []) as GameRootRow[]));
    if (!data || data.length < 500) break;
  }

  const rootByNamespace = new Map<string, GameRootRow>();
  for (const game of games) {
    if (!game.parent_id && game.namespace !== "roblox") {
      rootByNamespace.set(game.namespace, game);
    }
  }

  const visibleGames = games.filter((game) => game.namespace !== "roblox" && rootByNamespace.has(game.namespace));
  if (!visibleGames.length) return [];

  const gameById = new Map(visibleGames.map((game) => [game.id, game]));
  const ids = visibleGames.map((game) => game.id);
  const rows: GameWikiRow[] = [];

  for (let start = 0; start < ids.length; start += 100) {
    for (let offset = 0;; offset += 500) {
      const { data, error } = await db
        .from("game_wiki_pages_view")
        .select("id,game_id,namespace,title,canonical_path,cover_image,published_at,created_at,updated_at,content_updated_at")
        .in("game_id", ids.slice(start, start + 100))
        .eq("is_published", true)
        .or(`published_at.is.null,published_at.lte.${now}`)
        .order("id")
        .range(offset, offset + 499);
      if (error) throw error;
      rows.push(...((data ?? []) as GameWikiRow[]));
      if (!data || data.length < 500) break;
    }
  }

  return rows
    .filter((row) => Boolean(row.canonical_path?.trim()) && Boolean(row.title?.trim()))
    .map((row) => {
      const game = gameById.get(row.game_id);
      const root = rootByNamespace.get(row.namespace);
      return {
        id: `game:${row.id}`,
        href: row.canonical_path,
        title: row.title,
        gameLabel: root?.title || game?.title || row.namespace,
        image: row.cover_image ?? game?.cover_image ?? root?.cover_image ?? root?.hero_image ?? null,
        updatedAt: row.content_updated_at ?? row.updated_at ?? row.published_at ?? row.created_at ?? null
      };
    });
}

const cachedAllPublishedWikis = publicContentCache(
  async (): Promise<AllWikiCardEntry[]> => {
    const [robloxWikis, nonRobloxWikis] = await Promise.all([
      listPublishedWikiPages(),
      fetchPublishedNonRobloxWikis()
    ]);

    const merged = new Map<string, AllWikiCardEntry>();
    for (const page of robloxWikis) {
      const href = `/wiki/${page.slug}`;
      merged.set(href, {
        id: `roblox:${page.id}`,
        href,
        title: page.title,
        gameLabel: "Roblox",
        image: resolveWikiCardImage(page),
        updatedAt: page.content_updated_at ?? page.updated_at ?? page.published_at ?? page.created_at ?? null
      });
    }
    for (const entry of nonRobloxWikis) {
      if (!merged.has(entry.href)) {
        merged.set(entry.href, entry);
      }
    }

    return [...merged.values()].sort(
      (a, b) => timestampOf(b.updatedAt) - timestampOf(a.updatedAt) || a.title.localeCompare(b.title)
    );
  },
  ["all-wiki-directory-v1"],
  {
    revalidate: 21600,
    tags: ["wiki-index"]
  }
);

export async function listAllPublishedWikis(): Promise<AllWikiCardEntry[]> {
  return cachedAllPublishedWikis();
}

export async function loadAllWikiIndexPageData(currentPage = 1, pageSize = WIKI_DIRECTORY_PAGE_SIZE) {
  const allWikis = await cachedAllPublishedWikis();
  const total = allWikis.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = allWikis.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const latestUpdatedAt = allWikis[0]?.updatedAt ?? null;

  return {
    pages,
    total,
    totalPages,
    currentPage,
    latestUpdatedAt
  };
}

export type AllWikiIndexPageData = Awaited<ReturnType<typeof loadAllWikiIndexPageData>>;

/**
 * Only what the browser needs to filter, sort and draw a card. The rows are in
 * default order, so a short position stands in for the ID (the sort tie-break).
 */
function leanWikiEntry(page: WikiListEntry, index: number): WikiListEntry {
  return {
    id: String(index).padStart(5, "0"),
    slug: page.slug,
    title: page.title,
    cover_image: resolveWikiCardImage(page),
    content_updated_at: page.content_updated_at ?? page.updated_at ?? page.published_at ?? page.created_at ?? null,
    universe_genre_l1: page.universe_genre_l1 ?? null,
    ...(page.playing == null ? {} : { playing: page.playing, last_playing_refreshed_at: page.last_playing_refreshed_at })
  };
}

// Filters (?q, ?genre, ?sort) run in the browser over `entries`. Reading the
// query here would make the page render on every request with no caching.
export async function loadWikiIndexPageData(currentPage = 1) {
  const allPages = selectWikiIndexPages(await listPublishedWikiPages(), wikiIndexOptions());
  return {
    pages: allPages.slice((currentPage - 1) * WIKI_PAGE_SIZE, currentPage * WIKI_PAGE_SIZE),
    entries: allPages.map(leanWikiEntry),
    total: allPages.length,
    allPages,
    totalPages: Math.max(1, Math.ceil(allPages.length / WIKI_PAGE_SIZE)),
    currentPage,
    genres: [...new Set(allPages.map((page) => page.universe_genre_l1).filter((genre): genre is string => Boolean(genre)))].sort()
  };
}

export type WikiIndexPageData = Awaited<ReturnType<typeof loadWikiIndexPageData>>;

async function loadFeaturedCollections(pages: WikiListEntry[]) {
  const wikiBySlug = new Map(pages.map((page) => [page.slug, page]));
  const collections = (await listPublishedWikiCollectionPages()).filter((page) => wikiBySlug.has(page.wiki_slug) && page.published_dataset_id);
  const featured = [];
  const seen = new Set<string>();
  for (const page of [...collections].sort((a, b) => (b.item_count ?? 0) - (a.item_count ?? 0))) {
    if (seen.has(page.wiki_slug)) continue;
    seen.add(page.wiki_slug);
    featured.push(page);
    if (featured.length === 4) break;
  }
  return Promise.all(featured.map(async (page) => ({
    page,
    // Both rows are already loaded, so each card needs only its image query.
    images: await listGameCollectionImageUrls(page.code, 4, { page, wiki: wikiBySlug.get(page.wiki_slug) }).catch(() => page.thumb_url ? [page.thumb_url] : [])
  })));
}

type WikiEventRow = { event_id: string; universe_id: number; title: string | null; display_title: string | null; start_utc: string; end_utc: string; event_status: string | null };

async function loadWikiEvents(pages: WikiListEntry[]) {
  const ids = pages.map((page) => page.universe_id).filter((id): id is number => id != null);
  if (!ids.length) return [];
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin().from("roblox_virtual_events")
    .select("event_id, universe_id, title, display_title, start_utc, end_utc, event_status")
    .in("universe_id", ids).gte("end_utc", now).not("start_utc", "is", null)
    .order("start_utc", { ascending: true }).limit(20);
  if (error) throw error;
  return (data as WikiEventRow[] ?? [])
    .filter((event) => !["cancelled", "canceled", "ended"].includes(event.event_status?.toLowerCase() ?? ""))
    .slice(0, 5)
    .map((event) => ({ ...event, wiki: pages.find((page) => page.universe_id === event.universe_id)! }));
}

export async function loadWikiOverview(pages: WikiListEntry[]) {
  const [activity, collections, events] = await Promise.allSettled([
    getStatsPlatformPage(), loadFeaturedCollections(pages), loadWikiEvents(pages)
  ]);
  for (const [name, result] of [["activity", activity], ["collections", collections], ["events", events]] as const) {
    if (result.status === "rejected") console.warn(`Wiki overview ${name} unavailable`, result.reason instanceof Error ? result.reason.message : "Data request failed");
  }
  return {
    activity: activity.status === "fulfilled" ? activity.value : null,
    collections: collections.status === "fulfilled" ? collections.value : [],
    events: events.status === "fulfilled" ? events.value : [],
    eventsAvailable: events.status === "fulfilled"
  };
}

export type WikiOverview = Awaited<ReturnType<typeof loadWikiOverview>>;
