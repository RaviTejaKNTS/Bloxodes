import "server-only";
import { listGameCards } from "@/lib/game-site-data";
import { supabaseAdmin } from "@/lib/supabase";
import {
  listActiveCodesForCodePageIds,
  listPublishedArticles,
  listPublishedChecklists,
  type ArticleWithRelations,
  type Code,
  type CodePageWithCounts
} from "@/lib/db";
import { listAllPublishedTools, type ToolDirectoryEntry } from "@/lib/tools";
import { getStatsHome } from "@/lib/stats";
import { getContentCounts } from "@/lib/content-counts";
import { listAllPublishedWikis, type AllWikiCardEntry } from "@/lib/wiki-index";
import { listPublishedNonRobloxChecklists, listPublishedNonRobloxQuizzes } from "@/lib/engagement/directory";
import { listPublishedTopLevelCatalogPages } from "@/lib/catalog";
import { resolveCatalogCardMeta, type CatalogIconKey } from "@/lib/catalog-card-meta";
import { AVATAR_CATALOG_MASTER_CODE, AVATAR_CATALOG_MASTER_TITLE } from "@/lib/roblox-avatar-catalog";
import { formatCompactNumber } from "@/lib/stats-format";

export type HomeLink = { href: string; label: string };

export type HomeCode = {
  code: string;
  reward: string | null;
  gameName: string;
  href: string;
  icon: string | null;
  firstSeenAt: string;
};

export type HomeCatalogCard = {
  href: string;
  title: string;
  count: number | null;
  unit: string | null;
  iconKey: CatalogIconKey | null;
};

export type HomeFranchise = {
  href: string;
  name: string;
  image: string | null;
  links: HomeLink[];
  hubLabel: string;
};

export type HomeSuggestionIcon =
  | "image"
  | "music"
  | "gift"
  | "package"
  | "shirt"
  | "map"
  | "calculator"
  | "book"
  | "ticket"
  | "checklist"
  | "quiz"
  | "stats"
  | "gamepad";

export type HomeSuggestionItem = {
  href: string;
  title: string;
  description: string;
  badge?: string | null;
  icon: HomeSuggestionIcon;
};

export type HomeSuggestionGroup = {
  id: string;
  label: string;
  items: HomeSuggestionItem[];
};

const CATALOG_PICKS = [
  "roblox-decal-ids",
  "roblox-music-ids",
  "free-roblox-items",
  "roblox-mesh-ids",
  AVATAR_CATALOG_MASTER_CODE,
  "roblox-color-codes"
];

/** Data the hero needs. A failure fails the render, so ISR keeps serving the last good page. */
async function load<T>(label: string, loader: () => Promise<T>): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    console.error(`Home data loader failed: ${label}`, error);
    throw error;
  }
}

/** Data for one block. A failure hides that block instead of taking the whole homepage down. */
async function loadOptional<T>(label: string, loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    console.error(`Home data loader failed, block hidden: ${label}`, error);
    return fallback;
  }
}

function timeOf(value: string | null | undefined, fallback: number): number {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? fallback : time;
}

const CODE_PAGE_FIELDS =
  "id,name,slug,cover_image,created_at,updated_at,universe_id,active_code_count,latest_code_first_seen_at,content_updated_at";

type CodePageRow = Omit<CodePageWithCounts, "active_count"> & { active_code_count: number | null };

function toCodePage(row: CodePageRow): CodePageWithCounts {
  return {
    ...row,
    active_count: row.active_code_count ?? 0,
    latest_code_first_seen_at: row.latest_code_first_seen_at ?? null,
    content_updated_at: row.content_updated_at ?? row.updated_at ?? null
  };
}

async function loadRecentCodePages(limit: number): Promise<CodePageWithCounts[]> {
  const { data, error } = await supabaseAdmin()
    .from("code_pages_index_view")
    .select(CODE_PAGE_FIELDS)
    .eq("is_published", true)
    .gt("active_code_count", 0)
    .not("latest_code_first_seen_at", "is", null)
    .order("latest_code_first_seen_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as CodePageRow[]).map(toCodePage);
}

async function loadUniverseIcons(ids: Array<number | null>): Promise<Map<number, string>> {
  const universeIds = ids.filter((id): id is number => typeof id === "number");
  if (!universeIds.length) return new Map();
  const { data, error } = await supabaseAdmin()
    .from("roblox_universes")
    .select("universe_id, icon_url")
    .in("universe_id", universeIds);
  if (error) throw error;
  return new Map(
    (data ?? [])
      .filter((row): row is { universe_id: number; icon_url: string } => typeof row.icon_url === "string" && Boolean(row.icon_url))
      .map((row) => [row.universe_id, row.icon_url])
  );
}

/** The newest active code of each page, read in one query. */
async function loadLatestActiveCodes(pages: CodePageWithCounts[]): Promise<Map<string, Code>> {
  if (!pages.length) return new Map();
  const latest = new Map<string, Code>();
  for (const code of await listActiveCodesForCodePageIds(pages.map((page) => page.id))) {
    if (!code.code) continue;
    const current = latest.get(code.code_page_id);
    if (!current || timeOf(code.first_seen_at, 0) > timeOf(current.first_seen_at, 0)) latest.set(code.code_page_id, code);
  }
  return latest;
}

function cleanRewardText(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.replace(/\s*Show (?:more|less)\s*$/i, "").trim();
  return cleaned || null;
}

function pickBalancedWikis(wikis: AllWikiCardEntry[], limit = 6): AllWikiCardEntry[] {
  const roblox = wikis.filter((entry) => entry.gameLabel === "Roblox");
  const other = wikis.filter((entry) => entry.gameLabel !== "Roblox");
  const picked: AllWikiCardEntry[] = [];
  let r = 0;
  let o = 0;

  // Alternate non-Roblox and Roblox wikis so visitors immediately see both sides of the site.
  while (picked.length < limit && (r < roblox.length || o < other.length)) {
    if (o < other.length) picked.push(other[o++]);
    if (picked.length < limit && r < roblox.length) picked.push(roblox[r++]);
  }
  return picked;
}

function pickBalancedTools(tools: ToolDirectoryEntry[], limit = 4): ToolDirectoryEntry[] {
  const priorityRoblox = ["roblox-profile-checker", "robux-to-usd-calculator", "roblox-devex-calculator"];
  const roblox = [...tools.filter((tool) => tool.gameLabel === "Roblox")].sort((a, b) => {
    const ai = priorityRoblox.indexOf(a.code);
    const bi = priorityRoblox.indexOf(b.code);
    if (ai !== -1 || bi !== -1) {
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    }
    return 0;
  });
  const other = tools.filter((tool) => tool.gameLabel !== "Roblox");
  const picked: ToolDirectoryEntry[] = [];
  let r = 0;
  let o = 0;

  while (picked.length < limit && (r < roblox.length || o < other.length)) {
    if (r < roblox.length) picked.push(roblox[r++]);
    if (picked.length < limit && o < other.length) picked.push(other[o++]);
  }
  return picked;
}

function formatMetricBadge(count: number | null, unit: string | null): string | null {
  if (typeof count !== "number" || !Number.isFinite(count) || count <= 0) return null;
  const compact = count >= 1000 ? `${Math.floor(count / 1000).toLocaleString("en-US")}K+` : count.toLocaleString("en-US");
  return unit ? `${compact} ${unit}` : compact;
}

export async function loadHomePageData() {
  const [
    statsHome,
    recentCodePages,
    allWikis,
    allTools,
    counts,
    articles,
    checklists,
    nonRobloxChecklists,
    nonRobloxQuizzes,
    catalogPages,
    publishedGames
  ] = await Promise.all([
    load("stats home", () => getStatsHome({ lightweight: true })),
    loadOptional("recent code pages", () => loadRecentCodePages(8), []),
    load("wiki directory", () => listAllPublishedWikis()),
    loadOptional("all tools", () => listAllPublishedTools(), []),
    load("content counts", () => getContentCounts()),
    loadOptional("articles", () => listPublishedArticles(6), []),
    loadOptional("checklists", () => listPublishedChecklists(200), []),
    loadOptional("non-roblox checklists", () => listPublishedNonRobloxChecklists(), []),
    loadOptional("non-roblox quizzes", () => listPublishedNonRobloxQuizzes(), []),
    loadOptional("catalog pages", () => listPublishedTopLevelCatalogPages(), []),
    loadOptional("games", () => listGameCards(), [])
  ]);

  const statsByUniverse = new Map((statsHome.topGames ?? []).map((game) => [game.universeId, game]));
  const checklistTasks = (row: (typeof checklists)[number]) =>
    typeof row.leaf_item_count === "number" ? row.leaf_item_count : typeof row.item_count === "number" ? row.item_count : null;

  const catalogByCode = new Map(catalogPages.map((page) => [page.code, page]));
  const [codeIcons, latestCodes, catalogCards] = await Promise.all([
    loadOptional(
      "code page icons",
      () => loadUniverseIcons(recentCodePages.map((page) => page.universe_id)),
      new Map<number, string>()
    ),
    loadOptional("latest codes", () => loadLatestActiveCodes(recentCodePages), new Map<string, Code>()),
    Promise.all(
      CATALOG_PICKS.filter((code) => catalogByCode.has(code)).map(async (code): Promise<HomeCatalogCard> => {
        const meta = await loadOptional("catalog card", () => resolveCatalogCardMeta(code), {
          shortLabel: null,
          count: null,
          unit: null,
          icon: null
        });
        const page = catalogByCode.get(code)!;
        return {
          href: `/catalog/${code}`,
          title: meta.shortLabel ?? (code === AVATAR_CATALOG_MASTER_CODE ? AVATAR_CATALOG_MASTER_TITLE : page.title),
          count: meta.count,
          unit: meta.unit,
          iconKey: meta.icon
        };
      })
    )
  ]);

  // Fresh Roblox codes: newest active code per recently updated code page.
  const newCodes: HomeCode[] = recentCodePages
    .flatMap((page): HomeCode[] => {
      const code = latestCodes.get(page.id);
      if (!code) return [];
      const universeId = page.universe_id ?? -1;
      return [{
        code: code.code,
        reward: cleanRewardText(code.rewards_text),
        gameName: page.name.replace(/\s+codes$/i, ""),
        href: `/codes/${page.slug}`,
        icon: codeIcons.get(universeId) ?? statsByUniverse.get(universeId)?.iconUrl ?? page.cover_image ?? null,
        firstSeenAt: code.first_seen_at
      }];
    })
    .slice(0, 6);

  const catalogByHref = new Map(catalogCards.map((card) => [card.href, card]));
  const decalCard = catalogByHref.get("/catalog/roblox-decal-ids");
  const musicCard = catalogByHref.get("/catalog/roblox-music-ids");
  const freeCard = catalogByHref.get("/catalog/free-roblox-items");
  const meshCard = catalogByHref.get("/catalog/roblox-mesh-ids");

  const featuredWikis = pickBalancedWikis(allWikis, 6);
  const featuredTools = pickBalancedTools(allTools, 4);
  const totalChecklists = counts.checklists + nonRobloxChecklists.length;
  const totalQuizzes = counts.quizzes + nonRobloxQuizzes.length;
  const featuredArticles = articles.filter(
    (article): article is ArticleWithRelations & { slug: string } => Boolean(article.slug)
  );

  const totalFranchises = publishedGames.length;
  const franchises: HomeFranchise[] = publishedGames.slice(0, 6).map((game) => ({
    href: game.href,
    name: game.title,
    image: game.image,
    hubLabel: game.title,
    links: game.pages.filter((page) => page.href !== game.href).slice(0, 3).map((page) => ({ href: page.href, label: page.title }))
  }));

  const livePlayersLabel =
    typeof statsHome.totals?.livePlayers === "number" && statsHome.totals.livePlayers > 0
      ? `${formatCompactNumber(statsHome.totals.livePlayers)} online`
      : null;

  const suggestions: HomeSuggestionGroup[] = [
    {
      id: "popular",
      label: "Top picks",
      items: [
        {
          href: "/catalog/roblox-decal-ids",
          title: "Roblox Decal IDs",
          description: "Search and copy verified image and decal codes.",
          badge: formatMetricBadge(decalCard?.count ?? null, "IDs") ?? "Image codes",
          icon: "image"
        },
        {
          href: "/catalog/roblox-music-ids",
          title: "Roblox Music IDs",
          description: "Find working song and audio IDs for boomboxes.",
          badge: formatMetricBadge(musicCard?.count ?? null, "songs") ?? "Audio IDs",
          icon: "music"
        },
        {
          href: "/maps/gta5",
          title: "GTA 5 Interactive Map",
          description: "Track collectibles, stunts, and story locations.",
          badge: "Interactive map",
          icon: "map"
        },
        {
          href: "/tools/roblox-profile-checker",
          title: "Roblox Profile Checker",
          description: "Look up any player by username, badges, and join date.",
          badge: "Player lookup",
          icon: "calculator"
        }
      ]
    },
    {
      id: "catalogs",
      label: "Catalogs",
      items: [
        {
          href: "/catalog/roblox-items-and-bundles/roblox-clothing/classic-shirts",
          title: "Classic Shirt Codes",
          description: "Browse classic Roblox shirt IDs ready to copy.",
          badge: "Clothing IDs",
          icon: "shirt"
        },
        {
          href: "/catalog/free-roblox-items",
          title: "Free Roblox Items",
          description: "Accessories, clothing, bundles, and emotes at 0 Robux.",
          badge: formatMetricBadge(freeCard?.count ?? null, "items") ?? "Free items",
          icon: "gift"
        },
        {
          href: "/catalog/roblox-mesh-ids",
          title: "Roblox Mesh IDs",
          description: "Searchable 3D mesh assets for Studio builds.",
          badge: formatMetricBadge(meshCard?.count ?? null, "meshes") ?? "3D meshes",
          icon: "package"
        },
        {
          href: "/catalog/roblox-color-codes",
          title: "Roblox Color Codes",
          description: "BrickColor names, RGB values, and hex codes.",
          badge: "Color lookup",
          icon: "image"
        }
      ]
    },
    {
      id: "games",
      label: "Games",
      items: [
        {
          href: "/games/roblox",
          title: "Roblox Hub",
          description: "Platform stats, top Roblox wikis, collections, and events.",
          badge: livePlayersLabel ?? "Roblox",
          icon: "gamepad"
        },
        ...franchises.slice(0, 3).map((game) => ({
          href: game.href,
          title: game.name,
          description: game.links.length
            ? game.links.map((link) => link.label).slice(0, 2).join(" · ")
            : `Guides, wikis, and tools for ${game.name}.`,
          badge: "Game hub",
          icon: "book" as const
        }))
      ]
    },
    {
      id: "trackers",
      label: "Tools & Trackers",
      items: [
        {
          href: "/tools",
          title: "Game Tools & Calculators",
          description: "Robux, Minecraft, and game-specific planners.",
          badge: allTools.length ? `${allTools.length} tools` : "Calculators",
          icon: "calculator"
        },
        {
          href: "/checklists",
          title: "100% Checklists",
          description: "Save completion progress across Roblox and GTA.",
          badge: totalChecklists ? `${totalChecklists} checklists` : "Trackers",
          icon: "checklist"
        },
        {
          href: "/quizzes",
          title: "Game Quizzes",
          description: "15-question runs across easy, medium, and hard tiers.",
          badge: totalQuizzes ? `${totalQuizzes} quizzes` : "Trivia",
          icon: "quiz"
        },
        {
          href: "/stats/games",
          title: "Live Roblox Rankings",
          description: "Most played games right now with live player counts.",
          badge: livePlayersLabel ?? "Live stats",
          icon: "stats"
        }
      ]
    }
  ];

  return {
    counts,
    totals: statsHome.totals,
    totalWikis: allWikis.length || counts.wiki,
    totalTools: allTools.length || counts.tools,
    totalChecklists,
    totalQuizzes,
    checklistTotals: Object.fromEntries(checklists.map((row) => [row.slug, checklistTasks(row) ?? 0])),
    suggestions,
    featuredWikis,
    catalogCards,
    featuredArticles,
    newCodes,
    featuredTools,
    franchises,
    totalFranchises
  };
}

export type HomePageData = Awaited<ReturnType<typeof loadHomePageData>>;
