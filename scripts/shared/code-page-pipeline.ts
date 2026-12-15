import type { CodePageFinal } from "../codes/final-contract";
import { commitFactoryPage, factoryPublicationPayload } from "../codes/factory-commit";
import { publicCopyFindings } from "../content/check-public-copy";
import "./load-env";

import { createClient } from "@supabase/supabase-js";
import { JSDOM } from "jsdom";
import sharp from "sharp";

import { syncCodePageCodesFromSources } from "@/lib/admin/code-page-import";
import { scrapeRobloxGameMetadata } from "@/lib/roblox/game-metadata";
import { ensureUniverseForRobloxLink } from "@/lib/roblox/universe";
import { toMediaPublicUrl } from "./storage-public-url";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE!,
  { global: { fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(30_000) }) } }
);

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

type ArticleResponse = {
  intro_md: string;
  redeem_md: string;
  troubleshoot_md: string;
  rewards_md: string;
  find_codes_md: string;
  meta_description: string;
  game_display_name: string;
};

type ProcessedArticle = ArticleResponse;

type LinkInfo = {
  url: string;
  label?: string;
};

type PlaceholderLinks = {
  roblox_link?: LinkInfo;
  community_link?: LinkInfo;
  discord_link?: LinkInfo;
  twitter_link?: LinkInfo;
  youtube_link?: LinkInfo;
};

export type ExistingCodePageRecord = {
  id: string;
  name: string;
  slug: string;
  is_published: boolean;
  roblox_link: string | null;
  community_link: string | null;
  discord_link: string | null;
  twitter_link: string | null;
  youtube_link: string | null;
  source_url: string | null;
  source_url_2: string | null;
  source_url_3: string | null;
  source_url_4: string | null;
  source_url_5: string | null;
  source_url_6: string | null;
  source_url_7: string | null;
  source_url_8: string | null;
  source_url_9: string | null;
  source_url_10: string | null;
  universe_id: number | null;
  intro_md: string | null;
  redeem_md: string | null;
  troubleshoot_md: string | null;
  rewards_md: string | null;
  find_codes_md: string | null;
  seo_description: string | null;
  created_at: string | null;
  universe: { playing: number | null } | { playing: number | null }[] | null;
};

const PRIMARY_SOURCE_FIELDS = ["source_url"] as const;
const ARTICLE_SOURCE_FIELDS = [
  "source_url_2",
  "source_url_3",
  "source_url_4",
  "source_url_5",
  "source_url_6",
  "source_url_7",
  "source_url_8",
  "source_url_9",
  "source_url_10"
] as const;
const ALL_ARTICLE_RESEARCH_SOURCE_FIELDS = [...PRIMARY_SOURCE_FIELDS, ...ARTICLE_SOURCE_FIELDS] as const;

type ResearchSourceField = (typeof ALL_ARTICLE_RESEARCH_SOURCE_FIELDS)[number];

async function fetchWithRetry(url: string, attempts = 2): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      if (response.ok) return response;
      lastError = new Error(`Fetch failed with status ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function splitSourceUrls(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((url) => normalizeExternalLink(url))
    .filter((url): url is string => Boolean(url));
}

function uniqueUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const url of urls) {
    if (seen.has(url)) continue;
    seen.add(url);
    result.push(url);
  }
  return result;
}

function sourceUrlsFromFields(game: ExistingCodePageRecord, fields: readonly ResearchSourceField[]): string[] {
  return uniqueUrls(fields.flatMap((field) => splitSourceUrls(game[field])));
}

function resolveHref(href: string | null | undefined, base: string): string | null {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function normalizeExternalLink(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function extractAnchorLabel(anchor: HTMLAnchorElement | Element | null | undefined): string | undefined {
  if (!anchor) return undefined;
  const raw =
    "textContent" in anchor && typeof anchor.textContent === "string"
      ? anchor.textContent
      : undefined;
  if (!raw) return undefined;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  return cleaned;
}

function isRobloxCommunityUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (!host.endsWith("roblox.com")) return false;
    const path = url.pathname.toLowerCase();
    return /^\/(communities|groups)(\/|$)/.test(path);
  } catch {
    return false;
  }
}

async function fetchCommunityLinkFromRobloxExperience(gameUrl: string): Promise<LinkInfo | null> {
  try {
    const response = await fetchWithRetry(gameUrl);
    const html = await response.text();
    const dom = new JSDOM(html, { url: gameUrl });
    const { document } = dom.window;

    const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"));
    const prioritized = anchors.filter((anchor) => anchor.classList.contains("text-name") && anchor.classList.contains("text-overflow"));

    const candidates = [...prioritized, ...anchors];
    for (const anchor of candidates) {
      const resolved = resolveHref(anchor.getAttribute("href"), gameUrl);
      if (!resolved) continue;
      if (isRobloxCommunityUrl(resolved)) {
        const label = extractAnchorLabel(anchor);
        return { url: resolved, label };
      }
    }
  } catch (error) {
    console.warn("⚠️ Failed to fetch Roblox community link:", error instanceof Error ? error.message : error);
  }
  return null;
}

async function collectRobloxMetadata(robloxLink?: string | null) {
  if (!robloxLink) {
    return { communityLink: null };
  }

  try {
    const scraped = await scrapeRobloxGameMetadata(robloxLink);
    const communityLink = scraped.communityLink;
    return { communityLink: communityLink ?? null };
  } catch (error) {
    console.warn("⚠️ Failed to scrape Roblox metadata:", error instanceof Error ? error.message : error);
    return { communityLink: null };
  }
}

export async function finalizeCodePage(
  game: ExistingCodePageRecord,
  parsed: ArticleResponse,
  socialLinks: PlaceholderLinks,
  metadata: { communityLink: string | null },
  factory: { universeId: number; interlinkCopy: string; fingerprint: string; linkedIds: string[]; socialLinks: CodePageFinal["social_links"] }
): Promise<void> {
  const displayName = sanitizeGameDisplayName(parsed.game_display_name, game.name);
  const robloxExperienceLink = socialLinks.roblox_link?.url ?? game.roblox_link ?? undefined;
  if (!socialLinks.community_link && robloxExperienceLink) {
    const scrapedCommunityLink = await fetchCommunityLinkFromRobloxExperience(robloxExperienceLink);
    if (scrapedCommunityLink) {
      socialLinks.community_link = scrapedCommunityLink;
      console.log(
        `🤖 Extracted community link from Roblox page: ${scrapedCommunityLink.url}${
          scrapedCommunityLink.label ? ` (${scrapedCommunityLink.label})` : ""
        }`
      );
    }
  }

  const defaultLabels: Record<keyof PlaceholderLinks, string> = {
    roblox_link: `${displayName} on Roblox`,
    community_link: `${displayName} Community`,
    discord_link: `${displayName} Discord`,
    twitter_link: `${displayName} Twitter`,
    youtube_link: `${displayName} YouTube Channel`,
  };

  const buildLink = (
    preferred: LinkInfo | undefined,
    fallbackUrl: string | null | undefined,
    fallbackLabel: string
  ): LinkInfo | undefined => {
    if (preferred?.url) {
      const label = preferred.label?.trim() || fallbackLabel;
      return { url: preferred.url, label };
    }
    if (fallbackUrl) {
      return { url: fallbackUrl, label: fallbackLabel };
    }
    return undefined;
  };

  const resolveSocialLink = (platform: "discord" | "twitter" | "youtube"): LinkInfo | undefined => {
    const url = factory.socialLinks[platform];
    return url ? { url, label: defaultLabels[`${platform}_link`] } : undefined;
  };

  const resolvedLinks: PlaceholderLinks = {
    roblox_link: buildLink(socialLinks.roblox_link, game.roblox_link, defaultLabels.roblox_link),
    community_link: buildLink(socialLinks.community_link, game.community_link, defaultLabels.community_link),
    discord_link: resolveSocialLink("discord"),
    twitter_link: resolveSocialLink("twitter"),
    youtube_link: resolveSocialLink("youtube"),
  };

  if (!resolvedLinks.community_link && metadata.communityLink) {
    resolvedLinks.community_link = { url: metadata.communityLink, label: defaultLabels.community_link };
  }

  const article = applyLinkPlaceholders(parsed, displayName, resolvedLinks);

  console.log(`📦 Updating draft content for "${game.name}" (${game.slug})...`);
  const updatePayload: Record<string, unknown> = {
    intro_md: article.intro_md,
    redeem_md: article.redeem_md,
    troubleshoot_md: article.troubleshoot_md,
    rewards_md: article.rewards_md,
    find_codes_md: article.find_codes_md,
    seo_description: article.meta_description,
  };

  if (resolvedLinks.roblox_link?.url) updatePayload.roblox_link = resolvedLinks.roblox_link.url;
  if (resolvedLinks.community_link?.url) updatePayload.community_link = resolvedLinks.community_link.url;
  updatePayload.discord_link = factory.socialLinks.discord;
  updatePayload.twitter_link = factory.socialLinks.twitter;
  updatePayload.youtube_link = factory.socialLinks.youtube;

  let resolvedUniverseId: number | null = null;
  if (resolvedLinks.roblox_link?.url) {
    try {
      const ensuredUniverse = await ensureUniverseForRobloxLink(supabase, resolvedLinks.roblox_link.url);
      if (ensuredUniverse.universeId) {
        if (ensuredUniverse.universeId !== factory.universeId) throw new Error("Roblox link universe differs from final.json");
        resolvedUniverseId = ensuredUniverse.universeId;
      }
    } catch (error) {
      console.warn(
        "⚠️ Failed to ensure Roblox universe:",
        error instanceof Error ? error.message : error
      );
    }
  }
  if (resolvedUniverseId != null) {
    updatePayload.universe_id = resolvedUniverseId;
  }

  const findings = Object.entries(article).flatMap(([field, value]) =>
    publicCopyFindings({ description_md: value }, field));
  findings.push(...publicCopyFindings({ description_md: factory.interlinkCopy }, "interlinking_copy_md"));
  if (findings.length) throw new Error(`Public copy check failed: ${JSON.stringify(findings)}`);

  let codesSynced = false;
  if (resolvedUniverseId != null) {
    const codeSourceUrls = sourceUrlsFromFields(game, ALL_ARTICLE_RESEARCH_SOURCE_FIELDS);
    console.log(`🔁 Refreshing code rows for ${game.slug} before publish...`);
    const syncResult = await syncCodePageCodesFromSources(supabase, game.id, codeSourceUrls);
    codesSynced = syncResult.errors.length === 0;
    if (codesSynced) {
      console.log(
        `✅ ${game.slug} codes refreshed: ${syncResult.codesUpserted} upserted from ${syncResult.codesFound} found.`
      );
    } else {
      console.warn(`⚠️ ${game.slug} code refresh failed; keeping page as draft: ${syncResult.errors.join(", ")}`);
    }
  }

  await commitFactoryPage(supabase, game.id, {
    ...factoryPublicationPayload({ ...game, ...article, universe_id: factory.universeId,
      roblox_link: game.roblox_link ?? "", social_links: factory.socialLinks, interlinking_copy_md: factory.interlinkCopy }),
    ...updatePayload
  }, factory, resolvedUniverseId, codesSynced, () => prepareCoverImage({
    slug: game.slug, name: game.name, id: game.id, robloxLink: resolvedLinks.roblox_link?.url ?? null
  }));
}

function applyLinkPlaceholders(article: ArticleResponse, gameName: string, links: PlaceholderLinks): ProcessedArticle {
  const displayName = sanitizeGameDisplayName(article.game_display_name, gameName);
  let intro = article.intro_md;
  let redeem = links.roblox_link ? ensureLaunchPlaceholder(article.redeem_md, displayName) : article.redeem_md;
  let troubleshoot = article.troubleshoot_md;
  let rewards = article.rewards_md;
  let findCodes = article.find_codes_md;
  const metaDescription = formatMetaDescription(article.meta_description, displayName);

  const hasPlaceholder = (key: keyof PlaceholderLinks) => {
    const token = new RegExp(`\\[\\[${key}\\|`, "i");
    return token.test(intro) || token.test(redeem) || token.test(troubleshoot) || token.test(rewards);
  };

  const defaultLabelForKey = (key: keyof PlaceholderLinks): string => {
    switch (key) {
      case "roblox_link":
        return `${displayName} on Roblox`;
      case "community_link":
        return `${displayName} Community`;
      case "discord_link":
        return `${displayName} Discord`;
      case "twitter_link":
        return `${displayName} Twitter`;
      case "youtube_link":
        return `${displayName} YouTube Channel`;
      default:
        return displayName;
    }
  };

  const wrapWithRegex = (value: string, regex: RegExp, key: keyof PlaceholderLinks, label: string) => {
    const pattern = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(value)) !== null) {
      const full = match[0];
      const index = match.index;
      const before = value.slice(Math.max(0, index - 2), index);
      if (before.includes("[[")) {
        continue;
      }
      const replacement = `[[${key}|${label}]]`;
      const updated = value.slice(0, index) + replacement + value.slice(index + full.length);
      return { applied: true, value: updated };
    }
    return { applied: false, value };
  };

  const wrapWithKeyword = (value: string, keyword: string, key: keyof PlaceholderLinks, label: string) => {
    const escaped = escapeRegExp(keyword);
    const pattern = new RegExp(`\\b${escaped}\\b`, "gi");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(value)) !== null) {
      const full = match[0];
      const index = match.index;
      const before = value.slice(Math.max(0, index - 2), index);
      if (before.includes("[[")) {
        continue;
      }
      const replacement = `[[${key}|${label}]]`;
      const updated = value.slice(0, index) + replacement + value.slice(index + full.length);
      return { applied: true, value: updated };
    }

    return { applied: false, value };
  };

  const appendSentence = (value: string, sentence: string) => {
    const trimmed = value.trimEnd();
    const separator = trimmed.length ? "\n\n" : "";
    return `${trimmed}${separator}${sentence}`;
  };

  const ensurePlaceholder = (
    key: keyof PlaceholderLinks,
    keywords: string[],
    regexes: RegExp[],
    buildFallback: (label: string) => string
  ) => {
    const link = links[key];
    if (!link?.url) return;
    if (hasPlaceholder(key)) return;

    const label = link.label?.trim() || defaultLabelForKey(key);
    const keywordPool = Array.from(new Set([label, ...keywords])).filter(Boolean) as string[];

    const fields = [
      { get: () => redeem, set: (val: string) => (redeem = val) }
    ];

    for (const regex of regexes) {
      for (const field of fields) {
        const result = wrapWithRegex(field.get(), regex, key, label);
        if (result.applied) {
          field.set(result.value);
          return;
        }
      }
    }

    for (const keyword of keywordPool) {
      for (const field of fields) {
        const result = wrapWithKeyword(field.get(), keyword, key, label);
        if (result.applied) {
          field.set(result.value);
          return;
        }
      }
    }

    redeem = appendSentence(redeem, buildFallback(label));
  };

  ensurePlaceholder(
    "roblox_link",
    [displayName],
    [],
    (label) => `Visit [[roblox_link|${label}]] to hop in and start playing.`
  );
  // Only the Roblox launch placeholder is required; all other placeholders should be stripped
  const stripNonRobloxPlaceholders = (value: string): string =>
    value.replace(/\[\[(?!roblox_link)[a-z0-9_]+\|([^\]]+)\]\]/gi, "$1");

  intro = stripNonRobloxPlaceholders(intro);
  redeem = stripNonRobloxPlaceholders(redeem);
  troubleshoot = stripNonRobloxPlaceholders(troubleshoot);
  rewards = stripNonRobloxPlaceholders(rewards);
  findCodes = stripNonRobloxPlaceholders(findCodes);

  return {
    intro_md: intro,
    redeem_md: redeem,
    troubleshoot_md: troubleshoot,
    rewards_md: rewards,
    find_codes_md: findCodes,
    meta_description: metaDescription,
    game_display_name: displayName,
  };
}

function ensureLaunchPlaceholder(markdown: string, gameName: string): string {
  if (markdown.includes("[[roblox_link|")) {
    return markdown;
  }

  const escapedName = escapeRegExp(gameName);
  const pattern = new RegExp(`Launch\\s+(?:the\\s+)?${escapedName}`, "gi");

  if (!pattern.test(markdown)) {
    return markdown;
  }

  return markdown.replace(pattern, (match) => `[[roblox_link|${match}]]`);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatMetaDescription(raw: string, gameName: string): string {
  const withoutPlaceholders = raw.replace(/\[\[[a-z0-9_]+\|([^\]]+)\]\]/gi, "$1");
  const withoutQuotes = withoutPlaceholders.replace(/["“”]+/g, "");
  const normalized = withoutQuotes.replace(/\s+/g, " ").trim();
  const fallback = `Discover the latest ${gameName} codes, rewards, and easy redemption tips.`;
  const base = normalized.length ? normalized : fallback;
  if (base.length <= 160) {
    return base;
  }
  const sliceLimit = 159;
  let truncated = base.slice(0, sliceLimit);
  const lastSpace = truncated.lastIndexOf(" ");
  if (lastSpace > 120) {
    truncated = truncated.slice(0, lastSpace);
  }
  return `${truncated.trim()}…`;
}

function sanitizeGameDisplayName(raw: string | undefined, fallback: string): string {
  const fallbackValue = fallback.trim();
  if (!raw) return fallbackValue;
  const cleaned = raw
    .replace(/\[\[[a-z0-9_]+\|([^\]]+)\]\]/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length ? cleaned : fallbackValue;
}

async function prepareCoverImage(game: { slug: string; name: string; id?: string; robloxLink?: string | null }) {
  if (!process.env.SUPABASE_MEDIA_BUCKET) {
    console.log("⚠️ SUPABASE_MEDIA_BUCKET not configured. Skipping cover image upload.");
    return;
  }

  const existing = await supabase
    .from("code_pages")
    .select("id, cover_image")
    .eq("slug", game.slug)
    .maybeSingle();

  if (existing.error) {
    console.error("⚠️ Failed to check existing cover image:", existing.error.message);
    return;
  }

  const gameId = game.id ?? existing.data?.id ?? null;

  if (!gameId) {
    console.error("⚠️ Game record not found when preparing cover image.");
    return;
  }

  const coverImage = existing.data?.cover_image;
  if (coverImage) {
    console.log("ℹ️ Cover image already exists. Skipping upload.");
    return;
  }

  console.log("🖼️ Checking Roblox cover image...");
  let imageUrl: string | null = null;
  if (game.robloxLink) {
    imageUrl = await fetchRobloxExperienceThumbnail(game.robloxLink);
  }

  if (!imageUrl) {
    console.log("⚠️ No suitable image found.");
    return;
  }

  try {
    const uploadedUrl = await downloadResizeAndUploadImage({
      imageUrl,
      slug: game.slug,
      gameName: game.name,
    });

    if (!uploadedUrl) {
      console.log("⚠️ Upload failed or no URL returned.");
      return;
    }

    return uploadedUrl;
  } catch (err) {
    console.error("⚠️ Could not attach cover image:", err instanceof Error ? err.message : err);
  }
}

async function fetchRobloxExperienceThumbnail(gameUrl: string): Promise<string | null> {
  try {
    const viaApi = await fetchRobloxThumbnailViaApi(gameUrl);
    if (viaApi) {
      return viaApi;
    }

    const response = await fetch(gameUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!response.ok) {
      return null;
    }

    const html = await response.text();
    const dom = new JSDOM(html, { url: gameUrl });
    const { document } = dom.window;

    const ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute("content") ?? null;
    if (ogImage) {
      try {
        return new URL(ogImage, gameUrl).toString();
      } catch {
        /* ignore */
      }
    }

    const primaryImage = document.querySelector("img") as HTMLImageElement | null;
    if (primaryImage?.src) {
      try {
        return new URL(primaryImage.src, gameUrl).toString();
      } catch {
        /* ignore */
      }
    }

    return null;
  } catch (error) {
    console.warn("⚠️ Failed to fetch Roblox thumbnail:", error instanceof Error ? error.message : error);
    return null;
  }
}

async function fetchRobloxThumbnailViaApi(gameUrl: string): Promise<string | null> {
  try {
    const placeMatch = gameUrl.match(/roblox\.com\/(?:games|game-details)\/(\d+)/i);
    const placeId = placeMatch ? placeMatch[1] : null;
    if (!placeId) return null;

    const placeDetailsRes = await fetch(
      `https://games.roblox.com/v1/games/multiget-place-details?placeIds=${placeId}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
      }
    );

    if (!placeDetailsRes.ok) return null;
    const placeDetails = await placeDetailsRes.json();
    const universeId = Array.isArray(placeDetails) && placeDetails[0]?.universeId;
    if (!universeId) return null;

    const thumbRes = await fetch(
      `https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${universeId}&countPerUniverse=1&defaults=true&size=768x432&format=Png&isCircular=false`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
      }
    );

    if (!thumbRes.ok) return null;
    const thumbs = await thumbRes.json();
    const imageUrl = thumbs?.data?.[0]?.thumbnails?.[0]?.imageUrl ?? thumbs?.data?.[0]?.imageUrl;
    return typeof imageUrl === "string" ? imageUrl : null;
  } catch (error) {
    console.warn("⚠️ Roblox thumbnail API failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

async function downloadResizeAndUploadImage(params: {
  imageUrl: string;
  slug: string;
  gameName: string;
}): Promise<string | null> {
  const response = await fetch(params.imageUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
  });
  if (!response.ok) {
    console.warn("⚠️ Failed to download image:", response.statusText);
    return null;
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  const resized = await sharp(buffer)
    .resize(1200, 675, { fit: "cover", position: "attention" })
    .webp({ quality: 90, effort: 4 })
    .toBuffer();

  const fileBase = params.gameName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/(^-|-$)/g, "") || params.slug;

  const fileName = `${fileBase}-codes.webp`;
  const path = `games/${params.slug}/${fileName}`;

  const bucket = process.env.SUPABASE_MEDIA_BUCKET!;
  const storageClient = supabase.storage.from(bucket);

  const { error } = await storageClient.upload(path, resized, {
    contentType: "image/webp",
    upsert: true,
  });

  if (error) {
    console.error("⚠️ Failed to upload cover image:", error.message);
    return null;
  }

  const publicUrl = storageClient.getPublicUrl(path);
  return toMediaPublicUrl(publicUrl.data.publicUrl);
}

export async function publishFactoryCopy(game: ExistingCodePageRecord, article: CodePageFinal, universeId: number, interlinkCopy: string, fingerprint: string, linkedIds: string[]) {
  // Factory social links come only from the reviewed bundle, never code sources.
  const social: PlaceholderLinks = { roblox_link: game.roblox_link ? { url: game.roblox_link } : undefined };
  const metadata = await collectRobloxMetadata(game.roblox_link);
  return finalizeCodePage(game, article, social, metadata, { universeId, interlinkCopy, fingerprint, linkedIds, socialLinks: article.social_links });
}
