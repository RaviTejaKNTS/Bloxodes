import "server-only";

import { publicContentCache } from "@/lib/public-content-cache";
import { getWikiPageBySlug } from "@/lib/wiki";
import { resolveWikiMetadataImage } from "@/lib/wiki-images";
import { gameImageUrl } from "@/lib/game-images";
import { getWikiCollectionPageByCode, type WikiCollectionPageContent } from "@/lib/wiki-collections";
import { listPublishedWikiCollectionRuntimeImages } from "@/lib/wiki-collection-runtime";

const COLLECTION_IMAGES_REVALIDATE_SECONDS = 86400;

function normalizeCollectionCode(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\/+/g, "-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

type CollectionImagePage = Pick<WikiCollectionPageContent, "code" | "published_dataset_id" | "wiki_slug" | "thumb_url">;
type FallbackWiki = Parameters<typeof resolveWikiMetadataImage>[0];

/**
 * Rows the caller has already loaded. Passing them saves one full read of the
 * collection page (and of its wiki, when a card falls back to game artwork).
 */
export type LoadedCollectionImageSource = { page?: CollectionImagePage | null; wiki?: FallbackWiki | null };

async function readCollectionImageUrls(code: string, limit: number, loaded?: LoadedCollectionImageSource): Promise<string[]> {
  const page = loaded?.page ?? await getWikiCollectionPageByCode(code);
  if (!page) return [];

  const runtimeImages = await listPublishedWikiCollectionRuntimeImages(page, limit);
  if (runtimeImages === null) {
    throw new Error(`Required database runtime images for ${code} did not load. Local fallback is disabled.`);
  }
  if (runtimeImages.length) return runtimeImages;
  const fallback = await getWikiCollectionFallbackImage(page, loaded?.wiki);
  return fallback ? [fallback] : [];
}

export async function listGameCollectionImageUrls(code: string, limit = 6, loaded?: LoadedCollectionImageSource): Promise<string[]> {
  const normalizedCode = normalizeCollectionCode(code);
  if (!normalizedCode) return [];

  const requestedLimit = Number.isFinite(limit) ? Math.floor(limit) : 6;
  const safeLimit = Math.max(1, Math.min(12, requestedLimit));
  const cached = publicContentCache(
    () => readCollectionImageUrls(normalizedCode, safeLimit, loaded),
    ["game-collection-images-v4", normalizedCode, String(safeLimit)],
    {
      revalidate: COLLECTION_IMAGES_REVALIDATE_SECONDS,
      tags: ["collection-index", `collection:${normalizedCode}`]
    }
  );

  return cached();
}

export async function getWikiCollectionFallbackImage(
  page: Pick<WikiCollectionPageContent, "wiki_slug" | "thumb_url">,
  loadedWiki?: FallbackWiki | null
): Promise<string | null> {
  const thumbnail = gameImageUrl(page.thumb_url);
  if (thumbnail) return thumbnail;
  const wiki = loadedWiki ?? await getWikiPageBySlug(page.wiki_slug);
  return wiki ? gameImageUrl(resolveWikiMetadataImage(wiki)) || gameImageUrl(wiki.cover_image) || gameImageUrl(wiki.icon_url) : null;
}
