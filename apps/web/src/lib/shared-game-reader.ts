import { normalizeCollectionPageType } from "./wiki-collection-page-type";
import "server-only";

import { cache } from "react";
import { publicContentCache } from "@/lib/public-content-cache";
import { resolveWikiMediaUrl } from "@/lib/wiki-media";
import { supabaseAdmin } from "@/lib/supabase";
import { resolveGameCoverImage, resolveGameThumbnailImage, resolveGameCollectionImage } from "./game-images";
import { gameDatabase } from "./game-content-db";
import type { GameCollectionRenderConfig } from "@/lib/game-collections";

const REVALIDATE_SECONDS = 3600;
const BYPASS_CACHE = process.env.NODE_ENV === "development";

function normalizeSlug(value: string): string {
  return value.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
}

function humanizeSlug(value: string): string {
  return value
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export type GamePricingModel = "paid" | "free_to_play" | "freemium" | "subscription";

/** Ratings by board, for example { esrb: { rating: "M", label: "Mature 17+", descriptors: ["Blood"] } }. */
export type GameAgeRatings = Record<string, { rating: string; label?: string | null; descriptors?: string[]; url?: string | null }>;

export type GameStoreLink = {
  store: string;
  url: string;
  label?: string | null;
  platform?: string | null;
  external_id?: string | null;
};

export type GameSocialLink = { platform: string; url: string; label?: string | null };

/** IDs are strings, even when the store uses numbers. */
export type GameExternalIds = {
  steam_app_id?: string | null;
  igdb_id?: string | null;
  apple_app_id?: string | null;
  [source: string]: string | null | undefined;
};

export type GameMultiplayerInfo = {
  modes?: string[];
  single_player?: boolean | null;
  online_coop?: boolean | null;
  local_coop?: boolean | null;
  online_pvp?: boolean | null;
  split_screen?: boolean | null;
  min_players?: number | null;
  max_players?: number | null;
  max_players_online?: number | null;
  max_players_offline?: number | null;
  online?: boolean | null;
  local?: boolean | null;
  cross_play?: boolean | null;
  cross_play_platforms?: string[];
  cross_save?: boolean | null;
};

export type GamePlaytimeInfo = {
  main_story_hours?: number | null;
  main_extra_hours?: number | null;
  completionist_hours?: number | null;
  sample_count?: number | null;
  source?: string | null;
  updated_at?: string | null;
};

export type GameSystemRequirementSpecs = {
  os?: string | null;
  processor?: string | null;
  memory?: string | null;
  graphics?: string | null;
  directx?: string | null;
  storage?: string | null;
  notes?: string | null;
};

export type GameSteamDeckStatus = "verified" | "playable" | "unsupported" | "unknown";

export type GameSystemRequirements = {
  minimum?: GameSystemRequirementSpecs | null;
  recommended?: GameSystemRequirementSpecs | null;
  mac?: {
    minimum?: GameSystemRequirementSpecs | null;
    recommended?: GameSystemRequirementSpecs | null;
  } | null;
  linux?: {
    minimum?: GameSystemRequirementSpecs | null;
    recommended?: GameSystemRequirementSpecs | null;
  } | null;
  steam_deck?: GameSteamDeckStatus | null;
  updated_at?: string | null;
};

export type FranchiseTimelineEntry = {
  title: string;
  game_slug?: string | null;
  release_date?: string | null;
  release_year?: number | null;
  story_order?: number | null;
  content_kind?: "game" | "expansion" | "online" | "spinoff" | null;
  status?: "announced" | "upcoming" | "released" | null;
  platforms?: string[];
  developer?: string | null;
  cover_image?: string | null;
  setting?: string | null;
  summary?: string | null;
};

export type GamePlatformRating = {
  id: string;
  namespace: string;
  game_id: string;
  platform: "steam" | "igdb_critic" | "igdb_user" | "apple_app_store" | "metacritic_steam";
  external_id: string | null;
  score_numeric: number | null;
  score_display: string | null;
  review_count: number | null;
  recent_score_numeric: number | null;
  recent_score_display: string | null;
  recent_review_count: number | null;
  source_url: string | null;
  raw_summary_json: Record<string, unknown>;
  fetched_at: string;
  created_at: string;
  updated_at: string;
  game_slug: string;
  game_title: string;
};

export type SharedGameGame = {
  url_style?: "namespace" | "page_type";
  id: string;
  namespace: string;
  kind: "game" | "franchise";
  parent_id: string | null;
  content_kind: "game" | "expansion" | "online";
  parent_game_id: string | null;
  slug: string;
  title: string;
  short_title: string | null;
  installment: string | null;
  developer: string | null;
  publisher: string | null;
  description_md: string | null;
  cover_image: string | null;
  hero_image: string | null;
  official_url: string | null;
  release_dates_json: Record<string, unknown> | null;
  platforms_json: unknown[] | null;
  status: "announced" | "upcoming" | "released";
  is_published: boolean;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  initial_release_date?: string | null;
  release_year?: number | null;
  story_order?: number | null;
  timeline_summary?: string | null;
  genres_json?: string[] | null;
  age_ratings_json?: GameAgeRatings | null;
  store_links_json?: GameStoreLink[] | null;
  social_links_json?: GameSocialLink[] | null;
  external_ids_json?: GameExternalIds | null;
  pricing_model?: GamePricingModel | null;
  multiplayer_json?: GameMultiplayerInfo | null;
  playtime_json?: GamePlaytimeInfo | null;
  system_requirements_json?: GameSystemRequirements | null;
};

export type SharedGameWikiPage = {
  id: string;
  game_id: string;
  namespace: string;
  canonical_path: string;
  slug: string;
  title: string;
  seo_title: string | null;
  meta_description: string | null;
  description_md: string | null;
  cover_image: string | null;
  controls_json: unknown;
  tips_md: string | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
  game_title: string;
  game_short_title: string | null;
  game_installment: string | null;
  game_content_kind: "game" | "expansion" | "online";
  game_parent_game_id: string | null;
  game_kind: "game" | "franchise";
  parent_id: string | null;
  game_developer: string | null;
  game_publisher: string | null;
  game_description_md: string | null;
  game_cover_image: string | null;
  game_hero_image: string | null;
  game_official_url: string | null;
  game_release_dates_json: Record<string, unknown> | null;
  game_platforms_json: unknown[] | null;
  game_status: SharedGameGame["status"];
  play_order_md?: string | null;
  faq_json?: Array<{ q: string; a: string }> | null;
  timeline_entries_json?: FranchiseTimelineEntry[] | null;
  game_initial_release_date?: string | null;
  game_release_year?: number | null;
  game_story_order?: number | null;
  game_timeline_summary?: string | null;
  game_genres_json?: string[] | null;
  game_age_ratings_json?: GameAgeRatings | null;
  game_store_links_json?: GameStoreLink[] | null;
  game_social_links_json?: GameSocialLink[] | null;
  game_external_ids_json?: GameExternalIds | null;
  game_pricing_model?: GamePricingModel | null;
  game_multiplayer_json?: GameMultiplayerInfo | null;
  game_playtime_json?: GamePlaytimeInfo | null;
  game_system_requirements_json?: GameSystemRequirements | null;
};

export type SharedGameWikiListEntry = Pick<
  SharedGameWikiPage,
  | "id"
  | "slug"
  | "canonical_path"
  | "title"
  | "meta_description"
  | "cover_image"
  | "game_cover_image"
  | "game_hero_image"
  | "published_at"
  | "created_at"
  | "updated_at"
  | "content_updated_at"
>;

export type SharedGameWikiCollectionPage = {
  id: string;
  namespace: string;
  canonical_path: string;
  wiki_page_id: string;
  game_id: string;
  wiki_slug: string;
  collection_slug: string;
  code: string;
  page_type: "database" | "collectible";
  title: string;
  display_name: string;
  item_count: number;
  seo_title: string;
  meta_description: string;
  intro_md: string | null;
  how_it_works_md: string | null;
  description_md: string | null;
  description_json: Record<string, string> | null;
  faq_json: Array<{ q: string; a: string }> | null;
  schema_ld_json: Record<string, unknown> | null;
  thumb_url: string | null;
  wiki_md: string | null;
  wiki_sort_order: number | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
  published_dataset_id: string | null;
  game_title: string;
  game_short_title: string | null;
  game_content_kind: "game" | "expansion" | "online";
  game_parent_game_id: string | null;
  game_cover_image: string | null;
  game_hero_image: string | null;
};

export type SharedGameCollectionDatasetDocument = {
  meta: Record<string, unknown>;
  items: Array<{
    item: Record<string, unknown>;
    system: { slug: string; section: string; sortOrder: number; image: string | null };
  }>;
};

export type PublishedSharedGameCollectionRuntime = {
  datasetId: string;
  contentHash: string;
  itemCount: number;
  config: GameCollectionRenderConfig;
  document: SharedGameCollectionDatasetDocument;
  meta: Record<string, unknown>;
};


export function createGameReader(namespace: string) {
async function withCache<T>(key: string[], tags: string[], loader: () => Promise<T>): Promise<T> {
  if (BYPASS_CACHE) return loader();
  return publicContentCache(loader, key, { revalidate: REVALIDATE_SECONDS, tags })();
}

type SharedGameWikiImageFields = {
  cover_image?: string | null;
  game_cover_image?: string | null;
  game_hero_image?: string | null;
};

/** The wide artwork used for Game cards, metadata, and structured data. */
function resolveSharedGameWikiCoverImage(page: SharedGameWikiImageFields): string {
  return resolveGameCoverImage(page) || "";
}

/** The separate square-friendly artwork shown beside a Game wiki title. */
function resolveSharedGameWikiThumbnailImage(page: SharedGameWikiImageFields): string {
  return resolveGameThumbnailImage(page) || "";
}

async function listPublishedSharedGameGames(): Promise<SharedGameGame[]> {
  return withCache([namespace, "game-games-index-v1"], [namespace, "game-games-index"], async () => {
    const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
      .from("games")
      .select("*")
      .eq("is_published", true)
      .order("title", { ascending: true });
    if (error) {
      console.error("Error fetching Game games", error);
      throw error;
    }
    return (data ?? []) as SharedGameGame[];
  });
}

async function getSharedGameGameBySlug(slug: string): Promise<SharedGameGame | null> {
  const normalized = normalizeSlug(slug);
  if (!normalized) return null;
  return withCache([namespace, "game-game-v1", normalized], [namespace, "game-games-index", `game-${namespace}:game:${normalized}`], async () => {
    const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
      .from("games")
      .select("*")
      .eq("slug", normalized)
      .eq("is_published", true)
      .maybeSingle();
    if (error) {
      console.error("Error fetching Game game", error);
      throw error;
    }
    return (data as SharedGameGame | null) ?? null;
  });
}

async function listPublishedSharedGamePlatformRatings(gameId?: string): Promise<GamePlatformRating[]> {
  return withCache([namespace, "game-platform-ratings-v1", gameId ?? ""], [namespace, "game-games-index"], async () => {
    let query = gameDatabase(supabaseAdmin(), namespace)
      .from("platform_ratings_view")
      .select("*");
    if (gameId) query = query.eq("game_id", gameId);
    const { data, error } = await query
      .order("game_id", { ascending: true })
      .order("platform", { ascending: true });
    if (error) {
      console.error("Error fetching Game platform ratings", error);
      throw error;
    }
    return (data ?? []) as GamePlatformRating[];
  });
}

async function listPublishedSharedGameWikiPages(): Promise<SharedGameWikiListEntry[]> {
  return withCache([namespace, "game-wiki-index-v1"], [namespace, "game-wiki-index"], async () => {
    const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
      .from("wiki_pages_view")
      .select("id, slug, canonical_path, title, meta_description, cover_image, game_cover_image, game_hero_image, published_at, created_at, updated_at, content_updated_at")
      .eq("is_published", true)
      .eq("game_kind", "game")
      .order("content_updated_at", { ascending: false });
    if (error) {
      console.error("Error fetching Game wiki index", error);
      throw error;
    }
    return (data ?? []) as SharedGameWikiListEntry[];
  });
}

async function getSharedGameWikiPageBySlug(slug: string): Promise<SharedGameWikiPage | null> {
  const normalized = normalizeSlug(slug);
  if (!normalized) return null;
  return withCache([namespace, "game-wiki-page-v1", normalized], [namespace, "game-wiki-index", `game-${namespace}:wiki:${normalized}`], async () => {
    const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
      .from("wiki_pages_view")
      .select("*")
      .eq("slug", normalized)
      .eq("is_published", true)
      .maybeSingle();
    if (error) {
      console.error("Error fetching Game wiki page", error);
      throw error;
    }
    return (data as SharedGameWikiPage | null) ?? null;
  });
}

async function getSharedGameWikiCollectionPageByPath(
  wikiSlug: string,
  collectionSlug: string
): Promise<SharedGameWikiCollectionPage | null> {
  const wiki = normalizeSlug(wikiSlug);
  const collection = normalizeSlug(collectionSlug);
  if (!wiki || !collection) return null;
  return withCache(
    [namespace, "game-wiki-collection-v1", wiki, collection],
    [namespace, "game-wiki-collection-index", `game-${namespace}:wiki:${wiki}`, `game-${namespace}:wiki-collection:${wiki}/${collection}`],
    async () => {
      const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
        .from("wiki_collection_pages_view")
        .select("*")
        .eq("wiki_slug", wiki)
        .eq("collection_slug", collection)
        .eq("is_published", true)
        .not("published_dataset_id", "is", null)
        .maybeSingle();
      if (error) {
        console.error("Error fetching Game wiki collection", error);
        throw error;
      }
      return data ? { ...data, page_type: normalizeCollectionPageType(data.page_type) } as SharedGameWikiCollectionPage : null;
    }
  );
}

async function listPublishedSharedGameWikiCollectionsByWikiSlug(
  wikiSlug: string,
  gameId?: string
): Promise<SharedGameWikiCollectionPage[]> {
  const normalized = normalizeSlug(wikiSlug);
  if (!normalized) return [];
  return withCache(
    [namespace, "game-wiki-collections-by-wiki-v1", normalized, gameId ?? ""],
    [namespace, "game-wiki-collection-index", `game-${namespace}:wiki:${normalized}`],
    async () => {
      const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
        .from("wiki_collection_pages_view")
        .select("*")
        .eq(gameId ? "game_id" : "wiki_slug", gameId ?? normalized)
        .eq("is_published", true)
        .not("published_dataset_id", "is", null)
        .order("wiki_sort_order", { ascending: true, nullsFirst: false })
        .order("title", { ascending: true });
      if (error) {
        console.error("Error fetching Game wiki collections", error);
        throw error;
      }
      return (data ?? []).map((row) => ({ ...row, page_type: normalizeCollectionPageType(row.page_type) })) as SharedGameWikiCollectionPage[];
    }
  );
}

async function listPublishedSharedGameWikiCollections(): Promise<SharedGameWikiCollectionPage[]> {
  return withCache([namespace, "game-wiki-collections-index-v1"], [namespace, "game-wiki-collection-index"], async () => {
    const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
      .from("wiki_collection_pages_view")
      .select("*")
      .eq("is_published", true)
      .not("published_dataset_id", "is", null)
      .order("content_updated_at", { ascending: false });
    if (error) {
      console.error("Error fetching Game wiki collections index", error);
      throw error;
    }
    return (data ?? []).map((row) => ({ ...row, page_type: normalizeCollectionPageType(row.page_type) })) as SharedGameWikiCollectionPage[];
  });
}

async function listPublishedSharedGameWikiCollectionImageUrls(
  page: SharedGameWikiCollectionPage,
  limit = 6
): Promise<string[]> {
  if (!page.published_dataset_id) return [];
  const safeLimit = Math.max(1, Math.min(12, Math.floor(limit)));
  const images = await withCache(
    [namespace, "game-wiki-collection-images-v1", page.code, page.published_dataset_id, String(safeLimit)],
    [namespace, "game-wiki-collection-index", `game-${namespace}:wiki:${page.wiki_slug}`, `game-${namespace}:wiki-collection:${page.wiki_slug}/${page.collection_slug}`],
    async () => {
      const { data, error } = await gameDatabase(supabaseAdmin(), namespace)
        .from("wiki_collection_items")
        .select("image_key")
        .eq("dataset_id", page.published_dataset_id)
        .not("image_key", "is", null)
        .order("sort_order", { ascending: true })
        .order("item_slug", { ascending: true })
        .limit(safeLimit);
      if (error) {
        console.error("Error fetching Game collection images", error);
        throw error;
      }
      return (data ?? [])
        .map((row) => resolveWikiMediaUrl(row.image_key))
        .filter((url): url is string => Boolean(url));
    }
  );
  const fallback = resolveGameCollectionImage(page);
  return images.length ? images : fallback ? [fallback] : [];
}

async function loadPublishedSharedGameWikiCollectionRuntime(
  page: SharedGameWikiCollectionPage
): Promise<PublishedSharedGameCollectionRuntime | null> {
  if (!page.published_dataset_id) return null;
  const supabase = gameDatabase(supabaseAdmin(), namespace);
  const { data: datasetData, error: datasetError } = await supabase
    .from("wiki_collection_datasets")
    .select("id, schema_version, content_hash, item_count, meta_json")
    .eq("id", page.published_dataset_id)
    .eq("collection_page_id", page.id)
    .maybeSingle();
  if (datasetError) throw datasetError;
  if (!datasetData) throw new Error(`Published collection ${page.code} has no dataset`);

  const rows: Array<{
    item_slug: string;
    item_name: string;
    section: string;
    sort_order: number;
    image_key: string | null;
    fields_json: Record<string, unknown> | null;
  }> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("wiki_collection_items")
      .select("item_slug, item_name, section, sort_order, image_key, fields_json")
      .eq("dataset_id", datasetData.id)
      .order("sort_order", { ascending: true })
      .order("item_slug", { ascending: true })
      .range(from, from + 999);
    if (error) {
      console.error("Error fetching Game collection items", error);
      throw error;
    }
    const chunk = (data ?? []) as typeof rows;
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }

  if (rows.length !== datasetData.item_count) {
    throw new Error(`Game collection ${page.code} expected ${datasetData.item_count} items and loaded ${rows.length}.`);
  }

  const meta: Record<string, unknown> = {
    ...((datasetData.meta_json && typeof datasetData.meta_json === "object" && !Array.isArray(datasetData.meta_json)
      ? datasetData.meta_json
      : {}) as Record<string, unknown>),
    schemaVersion: datasetData.schema_version
  };
  const runtimeMeta = meta.runtime && typeof meta.runtime === "object" && !Array.isArray(meta.runtime)
    ? (meta.runtime as Record<string, unknown>)
    : {};
  const config: GameCollectionRenderConfig = {
    code: page.code,
    gameSlug: page.wiki_slug,
    gameName: typeof runtimeMeta.gameName === "string" && runtimeMeta.gameName.trim()
      ? runtimeMeta.gameName.trim()
      : page.game_short_title || page.game_title || humanizeSlug(page.wiki_slug),
    slug: page.collection_slug,
    label: page.display_name || humanizeSlug(page.collection_slug),
    sortOrder: page.wiki_sort_order ?? 0
  };
  return {
    datasetId: datasetData.id,
    contentHash: datasetData.content_hash,
    itemCount: datasetData.item_count,
    config,
    meta,
    document: {
      meta,
      items: rows.map((row) => ({
        item: { ...(row.fields_json ?? {}), name: row.item_name },
        system: {
          slug: row.item_slug,
          section: row.section,
          sortOrder: row.sort_order,
          image: resolveWikiMediaUrl(row.image_key)
        }
      }))
    }
  };
}

const getPublishedSharedGameWikiCollectionRuntime = cache(loadPublishedSharedGameWikiCollectionRuntime);

return { resolveSharedGameWikiCoverImage, resolveSharedGameWikiThumbnailImage, listPublishedSharedGameGames, getSharedGameGameBySlug, listPublishedSharedGamePlatformRatings, listPublishedSharedGameWikiPages, getSharedGameWikiPageBySlug, getSharedGameWikiCollectionPageByPath, listPublishedSharedGameWikiCollectionsByWikiSlug, listPublishedSharedGameWikiCollections, listPublishedSharedGameWikiCollectionImageUrls, getPublishedSharedGameWikiCollectionRuntime };
}
