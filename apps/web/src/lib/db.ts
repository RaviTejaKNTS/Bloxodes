import { quotePostgrestPattern } from "@/lib/postgrest-search";
import { publicContentCache } from "@/lib/public-content-cache";
import { requestCache } from "@/lib/request-cache";
import { ROBLOX_ARTICLE_GAME_SLUG, articleGameSlugFromUniverse } from "@/lib/slug";
import { supabaseAdmin } from "@/lib/supabase";
import { buildLoosePattern } from "@/lib/search-pattern";

export type Author = {
  id: string;
  name: string;
  slug: string;
  gravatar_email: string | null;
  avatar_url: string | null;
  bio_md: string | null;
  twitter: string | null;
  youtube: string | null;
  website: string | null;
  facebook: string | null;
  linkedin: string | null;
  instagram: string | null;
  roblox: string | null;
  discord: string | null;
  created_at: string;
  updated_at: string;
};

export type CodePage = {
  id: string;
  name: string;
  slug: string;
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
  roblox_link?: string | null;
  community_link?: string | null;
  discord_link?: string | null;
  twitter_link?: string | null;
  youtube_link?: string | null;
  expired_codes: string[] | null;
  cover_image: string | null;
  seo_title: string | null;
  seo_description: string | null;
  intro_md: string | null;
  redeem_md: string | null;
  find_codes_md: string | null;
  troubleshoot_md: string | null;
  rewards_md: string | null;
  universe_id: number | null;
  interlinking_ai_copy_md: string | null;
  is_published: boolean;
  published_at: string | null;
  re_rewritten_at?: string | null;
  created_at: string;
  updated_at: string;
  content_updated_at?: string | null;
};

export type Article = {
  namespace?: string | null;
  game_id?: string | null;
  game_title?: string | null;
  game_slug?: string | null;
  id: string;
  title: string;
  seo_title?: string | null;
  slug: string;
  content_md: string;
  cover_image: string | null;
  author_id: string | null;
  universe_id: number | null;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
  word_count: number | null;
  meta_description: string | null;
  sources: string[];
  tags: string[];
  faq_json: ArticleFaqEntry[];
};

export type ArticleFaqEntry = {
  q: string;
  a: string;
};

export type UniverseSummary = {
  universe_id: number;
  slug: string | null;
  display_name: string | null;
  name: string | null;
  icon_url?: string | null;
  genre_l1?: string | null;
  genre_l2?: string | null;
};

export type ArticleWithRelations = Article & {
  author: Author | null;
  universe: UniverseSummary | null;
};

export type ArticleGameSummary = {
  namespace?: string;
  gameId?: string;
  slug: string;
  title: string;
  universeId: number | null;
  articleCount: number;
  latestUpdatedAt: string | null;
  iconUrl: string | null;
  universe: UniverseSummary | null;
};

function normalizePositivePage(page: number): number {
  if (!Number.isFinite(page) || page < 1) return 1;
  const floored = Math.floor(page);
  return Number.isSafeInteger(floored) ? floored : 1;
}

function isOutOfRangePaginationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const candidate = error as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
    details?: unknown;
    hint?: unknown;
  };
  const code = typeof candidate.code === "string" ? candidate.code : "";
  if (code === "PGRST103") return true;

  const status =
    typeof candidate.status === "number"
      ? candidate.status
      : typeof candidate.status === "string"
      ? Number(candidate.status)
      : Number.NaN;
  if (status === 416) return true;

  const message = [candidate.message, candidate.details, candidate.hint]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return message.includes("range not satisfiable") || (message.includes("invalid") && message.includes("range"));
}

function isOutOfRangePaginationFailure(status: unknown, error: unknown): boolean {
  if (status === 416 || status === "416") return true;
  return isOutOfRangePaginationError(error);
}

function latestTimestamp(left: string | null, right: string | null): string | null {
  if (!left) return right;
  if (!right) return left;
  return new Date(right).getTime() > new Date(left).getTime() ? right : left;
}

const ARTICLE_INDEX_FIELDS =
  `id,title,slug,cover_image,meta_description,published_at,created_at,updated_at,is_published,` +
  `universe_id,author_id,` +
  `author:authors(id,name,slug,avatar_url,gravatar_email),` +
  `universe:roblox_universes(universe_id,slug,display_name,name,icon_url)`;
const MERGED_ARTICLE_INDEX_FIELDS = "id,title,slug,seo_title,cover_image,meta_description,published_at,created_at,updated_at,is_published,universe_id,author_id,namespace,game_id,game_title,author,universe";
const ARTICLE_DETAIL_FIELDS =
  `*, author:authors(id,name,slug,avatar_url,gravatar_email,bio_md,twitter,youtube,website,facebook,linkedin,instagram,roblox,discord,created_at,updated_at), universe:roblox_universes(universe_id,slug,display_name,name,icon_url,genre_l1,genre_l2)`;
const BYPASS_ARTICLE_CACHE = process.env.NODE_ENV === "development";

export type ChecklistPage = {
  id: string;
  universe_id: number;
  slug: string;
  title: string;
  description_md: string | null;
  seo_title: string | null;
  seo_description: string | null;
  published_at: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  item_count?: number;
  content_updated_at?: string | null;
  universe?: UniverseSummary | null;
};

export type ChecklistItem = {
  id: string;
  page_id: string;
  section_code: string;
  title: string;
  description: string | null;
  is_required: boolean;
  created_at: string;
  updated_at: string;
};

function compareChecklistSectionCodes(a: string, b: string): number {
  const aParts = a
    .split(".")
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
  const bParts = b
    .split(".")
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
  const maxLength = Math.max(aParts.length, bParts.length);

  for (let index = 0; index < maxLength; index += 1) {
    const aPart = aParts[index] ?? -1;
    const bPart = bParts[index] ?? -1;
    if (aPart !== bPart) return aPart - bPart;
  }

  return a.localeCompare(b);
}

function sortChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => {
    const sectionComparison = compareChecklistSectionCodes(a.section_code, b.section_code);
    if (sectionComparison !== 0) return sectionComparison;
    return a.title.localeCompare(b.title);
  });
}

export type Code = {
  id: string;
  code_page_id: string;
  code: string;
  status: "active"|"expired"|"check";
  rewards_text: string | null;
  level_requirement: number | null;
  is_new: boolean | null;
  posted_online: boolean;
  first_seen_at: string;
  last_seen_at: string;
};

export async function listAuthors(): Promise<Author[]> {
  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      const { data, error } = await sb
        .from("authors")
        .select("id, name, slug, avatar_url, gravatar_email, bio_md, twitter, youtube, website, facebook, linkedin, instagram, roblox, discord, created_at, updated_at")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Author[];
    },
    ["listAuthors"],
    {
      revalidate: 2592000, // 30 days
      tags: ["authors-index"]
    }
  );

  return cached();
}

/** Metadata and the page read the same author, so one render loads it once. */
export const getAuthorBySlug = requestCache(async (slug: string): Promise<Author | null> => {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("authors")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return (data as Author) || null;
});

type CodePageSummaryFields = Pick<CodePage, "id" | "name" | "slug" | "cover_image" | "created_at" | "updated_at" | "universe_id">;

export type CodePageWithCounts = CodePageSummaryFields & {
  active_count: number;
  latest_code_first_seen_at: string | null;
  content_updated_at: string | null;
  genre_l1?: string | null;
  genre_l2?: string | null;
};


type CodePageSummary = CodePageSummaryFields & {
  active_code_count?: number | null;
  latest_code_first_seen_at?: string | null;
  content_updated_at?: string | null;
  genre_l1?: string | null;
  genre_l2?: string | null;
  universe?: { genre_l1?: string | null; genre_l2?: string | null } | null;
};

function mapCodePageRowToCounts(row: CodePageSummary): CodePageWithCounts {
  return {
    ...row,
    active_count: row.active_code_count ?? 0,
    latest_code_first_seen_at: row.latest_code_first_seen_at ?? null,
    content_updated_at: row.content_updated_at ?? row.updated_at ?? null,
    genre_l1: row.genre_l1 ?? row.universe?.genre_l1 ?? null,
    genre_l2: row.genre_l2 ?? row.universe?.genre_l2 ?? null
  };
}

async function fetchCodePagesWithActiveCounts(limit?: number): Promise<CodePageWithCounts[]> {
  const sb = supabaseAdmin();
  let query = sb
    .from("code_pages_index_view")
    .select("id,name,slug,cover_image,created_at,updated_at,universe_id,genre_l1,genre_l2,active_code_count,latest_code_first_seen_at,content_updated_at")
    .eq("is_published", true)
    .order("content_updated_at", { ascending: false });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((row) => mapCodePageRowToCounts(row as CodePageSummary));
}

const cachedListCodePagesWithActiveCounts = publicContentCache(
  fetchCodePagesWithActiveCounts,
  ["listCodePagesWithActiveCounts"],
  {
    revalidate: 21600, // 6 hours
    tags: ["codes-index", "home"]
  }
);

export async function listCodePagesWithActiveCounts(): Promise<CodePageWithCounts[]> {
  return cachedListCodePagesWithActiveCounts();
}

/** The most recently updated code pages, for pages that show only a few of them. */
export async function listRecentCodePages(limit: number): Promise<CodePageWithCounts[]> {
  return fetchCodePagesWithActiveCounts(Math.max(1, Math.floor(limit)));
}

export async function listCodePagesWithActiveCountsPage(page: number, pageSize: number): Promise<{ games: CodePageWithCounts[]; total: number }> {
  const safePage = normalizePositivePage(page);
  const safePageSize = Math.max(1, pageSize);
  const offset = (safePage - 1) * safePageSize;

  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      try {
        const { data, count, error, status } = await sb
          .from("code_pages_index_view")
          .select(
            "id,name,slug,cover_image,created_at,updated_at,universe_id,genre_l1,genre_l2,active_code_count,latest_code_first_seen_at,content_updated_at",
            { count: "exact" }
          )
          .eq("is_published", true)
          .order("content_updated_at", { ascending: false })
          .order("id", { ascending: true })
          .range(offset, offset + safePageSize - 1);

        if (error) {
          if (!isOutOfRangePaginationFailure(status, error)) throw error;
          const { count, error: countError } = await sb
            .from("code_pages_index_view")
            .select("id", { count: "exact", head: true })
            .eq("is_published", true);
          if (countError) throw countError;
          return { games: [], total: count ?? 0 };
        }
        const games = (data ?? []).map((row) => mapCodePageRowToCounts(row as CodePageSummary));
        return { games, total: count ?? games.length };
      } catch (error) {
        if (!isOutOfRangePaginationError(error)) throw error;
        const { count, error: countError } = await sb
          .from("code_pages_index_view")
          .select("id", { count: "exact", head: true })
          .eq("is_published", true);
        if (countError) throw countError;
        return { games: [], total: count ?? 0 };
      }
    },
    [`listCodePagesWithActiveCountsPage:${safePage}:${safePageSize}`],
    {
      revalidate: 21600, // 6 hours
      tags: ["codes-index", "home"]
    }
  );

  return cached();
}

export async function listCodePagesWithActiveCountsByUniverseId(universeId: number, limit = 1): Promise<CodePageWithCounts[]> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("code_pages_index_view")
    .select(
      "id,name,slug,cover_image,created_at,updated_at,universe_id,genre_l1,genre_l2,active_code_count,latest_code_first_seen_at,content_updated_at"
    )
    .eq("is_published", true)
    .eq("universe_id", universeId)
    .order("content_updated_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((row) => mapCodePageRowToCounts(row as CodePageSummary));
}

function mapArticleIndexRows(rows: unknown[] | null | undefined): ArticleWithRelations[] {
  return ((rows ?? []) as Array<Record<string, unknown>>).map((row) => ({
    ...row,
    content_md: "",
    tags: [],
    sources: [],
    faq_json: [],
    word_count: null,
    author: (row as any).author ?? null,
    universe: (row as any).universe ?? null
  })) as unknown as ArticleWithRelations[];
}

async function fetchPublishedArticles(limit: number, offset: number): Promise<ArticleWithRelations[]> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("published_articles_view")
    .select(MERGED_ARTICLE_INDEX_FIELDS)
    .eq("is_published", true)
    .order("published_at", { ascending: false }).order("id", {ascending:true})
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return mapArticleIndexRows(data);
}

async function fetchPublishedArticlesPage(
  safePage: number,
  safePageSize: number
): Promise<{ articles: ArticleWithRelations[]; total: number }> {
  const offset = (safePage - 1) * safePageSize;
  const sb = supabaseAdmin();
  try {
    const { data, count, error, status } = await sb
      .from("published_articles_view")
      .select(MERGED_ARTICLE_INDEX_FIELDS, { count: "exact" })
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + safePageSize - 1);

    if (error) {
      if (!isOutOfRangePaginationFailure(status, error)) throw error;
      const { count, error: countError } = await sb
        .from("published_articles_view")
        .select("id", { count: "exact", head: true })
        .eq("is_published", true);
      if (countError) throw countError;
      return { articles: [], total: count ?? 0 };
    }
    const articles = mapArticleIndexRows(data);
    return { articles, total: count ?? articles.length };
  } catch (error) {
    if (!isOutOfRangePaginationError(error)) throw error;
    const { count, error: countError } = await sb
      .from("published_articles_view")
      .select("id", { count: "exact", head: true })
      .eq("is_published", true);
    if (countError) throw countError;
    return { articles: [], total: count ?? 0 };
  }
}

async function fetchPublishedArticlesByUniverseId(
  universeId: number,
  limit: number,
  offset: number
): Promise<ArticleWithRelations[]> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("articles")
    .select(ARTICLE_INDEX_FIELDS)
    .eq("is_published", true)
    .eq("universe_id", universeId)
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return mapArticleIndexRows(data);
}

// PostgREST returns at most 1,000 rows per request, whatever the limit asks for.
const POSTGREST_PAGE_SIZE = 1000;
const ARTICLE_SUMMARY_PAGE_SIZE = POSTGREST_PAGE_SIZE;

async function fetchPublishedArticleGameRows() {
  const sb = supabaseAdmin();
  const rows: unknown[] = [];
  // Read every page: a game whose articles all sit past the first 1,000 would
  // otherwise lose its /articles/games/<slug> archive while articles link to it.
  for (let offset = 0; ; offset += ARTICLE_SUMMARY_PAGE_SIZE) {
    const { data, error } = await sb
      .from("articles")
      .select(
        "id,universe_id,published_at,created_at,updated_at,universe:roblox_universes(universe_id,slug,display_name,name,icon_url)"
      )
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + ARTICLE_SUMMARY_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < ARTICLE_SUMMARY_PAGE_SIZE) return rows;
  }
}

type ArticleGameRow = {
  universe_id: number | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  universe?: UniverseSummary | UniverseSummary[] | null;
};

/** Groups Roblox articles by game archive. Rows are newest first, so the newest article names the game. */
function groupRobloxArticleGames(rows: ArticleGameRow[]): Map<string, ArticleGameSummary> {
  const groups = new Map<string, ArticleGameSummary>();
  for (const row of rows) {
    const universe = Array.isArray(row.universe) ? row.universe[0] ?? null : row.universe ?? null;
    const slug = universe ? articleGameSlugFromUniverse(universe) : ROBLOX_ARTICLE_GAME_SLUG;
    const title = universe?.display_name ?? universe?.name ?? "Roblox";
    const existing = groups.get(slug);
    const latest = row.updated_at ?? row.published_at ?? row.created_at ?? null;

    if (existing) {
      existing.articleCount += 1;
      existing.latestUpdatedAt = latestTimestamp(existing.latestUpdatedAt, latest);
      continue;
    }

    groups.set(slug, {
      slug,
      title,
      universeId: row.universe_id ?? null,
      articleCount: 1,
      latestUpdatedAt: latest,
      iconUrl: universe?.icon_url ?? null,
      universe
    });
  }
  return groups;
}

type SharedArticleGameRow = {
  game_slug: string;
  namespace: string;
  game_id: string;
  title: string;
  icon_url: string | null;
  article_count: number | string;
  latest_updated_at: string | null;
};

function mapSharedArticleGame(row: SharedArticleGameRow): ArticleGameSummary {
  return {
    slug: row.game_slug,
    namespace: row.namespace,
    gameId: row.game_id,
    title: row.title,
    universeId: null,
    universe: null,
    iconUrl: row.icon_url,
    articleCount: Number(row.article_count),
    latestUpdatedAt: row.latest_updated_at
  };
}

async function fetchArticleGameSummaries(): Promise<ArticleGameSummary[]> {
  const [rows, shared] = await Promise.all([
    fetchPublishedArticleGameRows(),
    supabaseAdmin().from("game_article_game_summary").select("*")
  ]);
  if (shared.error) throw shared.error;

  const groups = groupRobloxArticleGames(rows as ArticleGameRow[]);
  for (const row of (shared.data ?? []) as SharedArticleGameRow[]) {
    // The publisher refuses these clashes. If a later Roblox article creates one,
    // the Roblox archive keeps its URL and every other archive still works.
    if (groups.has(row.game_slug)) {
      console.warn(`[articles] Archive slug is already used, skipping game archive: ${row.game_slug}`);
      continue;
    }
    groups.set(row.game_slug, mapSharedArticleGame(row));
  }
  return Array.from(groups.values()).sort(
    (left, right) =>
      right.articleCount - left.articleCount ||
      (right.latestUpdatedAt ? new Date(right.latestUpdatedAt).getTime() : 0) -
        (left.latestUpdatedAt ? new Date(left.latestUpdatedAt).getTime() : 0) ||
      left.title.localeCompare(right.title)
  );
}

const ARTICLE_UNIVERSE_FIELDS = "universe_id,slug,display_name,name,icon_url";

/**
 * Finds the Roblox games behind an archive slug. The slug comes from the game's
 * name, so SQL narrows the list and articleGameSlugFromUniverse decides. Every
 * match is returned, because only the articles read can tell which one owns the archive.
 */
async function findUniversesForArticleGameSlug(slug: string): Promise<UniverseSummary[]> {
  // Archive slugs hold only letters, digits and single hyphens, so nothing here needs LIKE escaping.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return [];
  const sb = supabaseAdmin();
  const namePattern = `%${slug.replaceAll("-", "%")}%`;
  const universeId = slug.match(/^roblox-game-(\d{1,15})$/)?.[1];

  const matches = new Map<number, UniverseSummary>();
  const collect = async (
    readPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>
  ) => {
    for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
      const { data, error } = await readPage(offset, offset + POSTGREST_PAGE_SIZE - 1);
      if (error) throw error;
      const rows = (data ?? []) as UniverseSummary[];
      for (const universe of rows) {
        if (articleGameSlugFromUniverse(universe) === slug) matches.set(Number(universe.universe_id), universe);
      }
      if (rows.length < POSTGREST_PAGE_SIZE) return;
    }
  };

  await Promise.all([
    collect((from, to) => sb
      .from("roblox_universes")
      .select(ARTICLE_UNIVERSE_FIELDS)
      .or([
        `display_name.ilike.${quotePostgrestPattern(namePattern)}`,
        `slug.ilike.${quotePostgrestPattern(`${slug}%`)}`,
        ...(universeId ? [`universe_id.eq.${universeId}`] : [])
      ].join(","))
      .order("universe_id", { ascending: true })
      .range(from, to)),
    // Games saved without a display name use their Roblox name.
    collect((from, to) => sb
      .from("roblox_universes")
      .select(ARTICLE_UNIVERSE_FIELDS)
      .is("display_name", null)
      .ilike("name", namePattern)
      .order("universe_id", { ascending: true })
      .range(from, to))
  ]);
  return Array.from(matches.values());
}

async function fetchRobloxArticleGame(slug: string): Promise<ArticleGameSummary | null> {
  const platformArchive = slug === ROBLOX_ARTICLE_GAME_SLUG;
  const universes = platformArchive ? [] : await findUniversesForArticleGameSlug(slug);
  if (!platformArchive && !universes.length) return null;
  const universeById = new Map(universes.map((universe) => [Number(universe.universe_id), universe]));

  const sb = supabaseAdmin();
  const rows: ArticleGameRow[] = [];
  for (let offset = 0; ; offset += ARTICLE_SUMMARY_PAGE_SIZE) {
    const query = sb
      .from("articles")
      .select("id,universe_id,published_at,created_at,updated_at")
      .eq("is_published", true);
    const { data, error } = await (platformArchive
      ? query.is("universe_id", null)
      : query.in("universe_id", Array.from(universeById.keys())))
      .order("published_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + ARTICLE_SUMMARY_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as ArticleGameRow[];
    rows.push(...page.map((row) => ({
      ...row,
      universe: row.universe_id == null ? null : universeById.get(Number(row.universe_id)) ?? null
    })));
    if (page.length < ARTICLE_SUMMARY_PAGE_SIZE) break;
  }
  return groupRobloxArticleGames(rows).get(slug) ?? null;
}

/** One game's archive summary, without reading the articles of every other game. */
const fetchArticleGameSummaryBySlug = requestCache(async (slug: string): Promise<ArticleGameSummary | null> => {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return null;
  const [roblox, shared] = await Promise.all([
    fetchRobloxArticleGame(normalizedSlug),
    supabaseAdmin().from("game_article_game_summary").select("*").eq("game_slug", normalizedSlug).limit(1)
  ]);
  if (shared.error) throw shared.error;
  // A Roblox archive keeps its URL when another game has the same slug.
  if (roblox) return roblox;
  const row = ((shared.data ?? []) as SharedArticleGameRow[])[0];
  return row ? mapSharedArticleGame(row) : null;
});

async function fetchPublishedArticlesByArticleGameSlugPage(
  slug: string,
  safePage: number,
  safePageSize: number
): Promise<{ game: ArticleGameSummary; articles: ArticleWithRelations[]; total: number; totalPages: number } | null> {
  const game = await fetchArticleGameSummaryBySlug(slug);
  if (!game) return null;

  const offset = (safePage - 1) * safePageSize;
  const sb = supabaseAdmin();
  let query = sb
    .from("published_articles_view")
    .select(MERGED_ARTICLE_INDEX_FIELDS, { count: "exact" })
    .eq("is_published", true);
  query = game.gameId ? query.eq("game_id", game.gameId) : game.universeId == null ? query.is("universe_id", null).is("namespace",null) : query.eq("universe_id", game.universeId);
  const scopedQuery = query
    .order("published_at", { ascending: false })
    .order("id", { ascending: true })
    .range(offset, offset + safePageSize - 1);

  try {
    const { data, count, error, status } = await scopedQuery;
    if (error) {
      if (!isOutOfRangePaginationFailure(status, error)) throw error;
      return {
        game,
        articles: [],
        total: game.articleCount,
        totalPages: Math.max(1, Math.ceil(game.articleCount / safePageSize))
      };
    }
    const total = count ?? game.articleCount;
    return {
      game: { ...game, articleCount: total },
      articles: mapArticleIndexRows(data),
      total,
      totalPages: Math.max(1, Math.ceil(total / safePageSize))
    };
  } catch (error) {
    if (!isOutOfRangePaginationError(error)) throw error;
    return {
      game,
      articles: [],
      total: game.articleCount,
      totalPages: Math.max(1, Math.ceil(game.articleCount / safePageSize))
    };
  }
}

/** Metadata and the page read the same article, so one render loads it once. */
const fetchArticleBySlug = requestCache(async (normalizedSlug: string): Promise<ArticleWithRelations | null> => {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("articles")
    .select(ARTICLE_DETAIL_FIELDS)
    .eq("slug", normalizedSlug)
    .eq("is_published", true)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    const { getLiveSiteRoute } = await import("./site-route-page");
    const route = await getLiveSiteRoute(`/articles/${normalizedSlug}`);
    if (route === null || route?.source === "roblox" || route && route.page_type !== "article") return null;
    let query = sb.from("game_article_pages_view").select("*,author:authors(id,name,slug,avatar_url,gravatar_email,bio_md,twitter,youtube,website,facebook,linkedin,instagram,roblox,discord,created_at,updated_at)").eq("canonical_path", `/articles/${normalizedSlug}`);
    if (route) query = query.eq("id",route.page_id).eq("game_id",route.game_id!);
    const result = await query.maybeSingle();
    if (result.error) throw result.error;
    return result.data ? {...result.data,universe_id:null,universe:null,sources:(result.data.sources_json ?? []).map((source: {url:string})=>source.url)} as ArticleWithRelations : null;
  }
  return data as unknown as ArticleWithRelations;
});

async function fetchPublishedArticlesByAuthor(
  authorId: string,
  limit: number,
  offset: number
): Promise<ArticleWithRelations[]> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("published_articles_view")
    .select(MERGED_ARTICLE_INDEX_FIELDS)
    .eq("is_published", true)
    .eq("author_id", authorId)
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return mapArticleIndexRows(data);
}

const cachedListPublishedArticles = publicContentCache(
  async (limit: number, offset: number) => {
    return fetchPublishedArticles(limit, offset);
  },
  ["listPublishedArticles"],
  {
    revalidate: 21600, // 6 hours
    tags: ["articles-index", "home"]
  }
);

export async function listPublishedArticles(limit = 20, offset = 0): Promise<ArticleWithRelations[]> {
  if (BYPASS_ARTICLE_CACHE) {
    return fetchPublishedArticles(limit, offset);
  }
  return cachedListPublishedArticles(limit, offset);
}

export async function listPublishedArticlesPage(
  page: number,
  pageSize: number
): Promise<{ articles: ArticleWithRelations[]; total: number }> {
  const safePage = normalizePositivePage(page);
  const safePageSize = Math.max(1, pageSize);
  if (BYPASS_ARTICLE_CACHE) {
    return fetchPublishedArticlesPage(safePage, safePageSize);
  }

  const cached = publicContentCache(
    () => fetchPublishedArticlesPage(safePage, safePageSize),
    [`listPublishedArticlesPage:${safePage}:${safePageSize}`],
    {
      revalidate: 21600, // 6 hours
      tags: ["articles-index"]
    }
  );

  return cached();
}

// Other published articles about the same game: the shared game when the article has one,
// otherwise its Roblox experience, otherwise Roblox platform articles. One query.
export async function listRelatedPublishedArticles(
  scope: { gameId?: string | null; universeId?: number | null },
  excludeSlug: string,
  limit = 8
): Promise<ArticleWithRelations[]> {
  const sb = supabaseAdmin();
  let query = sb.from("published_articles_view").select(MERGED_ARTICLE_INDEX_FIELDS).eq("is_published", true);
  query = scope.gameId
    ? query.eq("game_id", scope.gameId)
    : scope.universeId != null
      ? query.eq("universe_id", scope.universeId)
      : query.is("universe_id", null).is("namespace", null);
  const { data, error } = await query
    .neq("slug", excludeSlug)
    .order("published_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return mapArticleIndexRows(data);
}

export async function listPublishedArticlesByUniverseId(
  universeId: number,
  limit = 3,
  offset = 0
): Promise<ArticleWithRelations[]> {
  const cacheKey = `listPublishedArticlesByUniverseId:${universeId}:${limit}:${offset}`;
  if (BYPASS_ARTICLE_CACHE) {
    return fetchPublishedArticlesByUniverseId(universeId, limit, offset);
  }
  const cached = publicContentCache(
    () => fetchPublishedArticlesByUniverseId(universeId, limit, offset),
    [cacheKey],
    {
      revalidate: 21600, // 6 hours
      tags: ["articles-index"]
    }
  );

  return cached();
}

export async function listArticleGameSummaries(): Promise<ArticleGameSummary[]> {
  if (BYPASS_ARTICLE_CACHE) {
    return fetchArticleGameSummaries();
  }
  const cached = publicContentCache(fetchArticleGameSummaries, ["listArticleGameSummaries"], {
    revalidate: 21600,
    tags: ["articles-index"]
  });
  return cached();
}

export async function getArticleGameSummaryBySlug(slug: string): Promise<ArticleGameSummary | null> {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return null;
  if (BYPASS_ARTICLE_CACHE) {
    return fetchArticleGameSummaryBySlug(normalizedSlug);
  }
  const cached = publicContentCache(
    () => fetchArticleGameSummaryBySlug(normalizedSlug),
    [`getArticleGameSummary:${normalizedSlug}`],
    {
      revalidate: 21600,
      tags: ["articles-index", `article-game:${normalizedSlug}`]
    }
  );
  return cached();
}

export async function listPublishedArticlesByArticleGameSlugPage(
  slug: string,
  page: number,
  pageSize: number
): Promise<{ game: ArticleGameSummary; articles: ArticleWithRelations[]; total: number; totalPages: number } | null> {
  const normalizedSlug = slug.trim().toLowerCase();
  const safePage = normalizePositivePage(page);
  const safePageSize = Math.max(1, pageSize);
  if (!normalizedSlug) return null;
  if (BYPASS_ARTICLE_CACHE) {
    return fetchPublishedArticlesByArticleGameSlugPage(normalizedSlug, safePage, safePageSize);
  }
  const cached = publicContentCache(
    () => fetchPublishedArticlesByArticleGameSlugPage(normalizedSlug, safePage, safePageSize),
    [`listPublishedArticlesByArticleGameSlugPage:${normalizedSlug}:${safePage}:${safePageSize}`],
    {
      revalidate: 21600,
      tags: ["articles-index", `article-game:${normalizedSlug}`]
    }
  );
  return cached();
}

export async function getArticleBySlug(slug: string): Promise<ArticleWithRelations | null> {
  const normalizedSlug = slug.trim().toLowerCase();
  if (BYPASS_ARTICLE_CACHE) {
    return fetchArticleBySlug(normalizedSlug);
  }
  const cached = publicContentCache(
    () => fetchArticleBySlug(normalizedSlug),
    [`getArticleBySlug:${normalizedSlug}`],
    {
      revalidate: 604800, // 7 days to align with article ISR
      tags: ["articles-index", `article:${normalizedSlug}`]
    }
  );

  return cached();
}

export async function listPublishedArticlesByAuthor(
  authorId: string,
  limit = 12,
  offset = 0,
  authorSlug?: string | null
): Promise<ArticleWithRelations[]> {
  const tagSlug = authorSlug?.trim().toLowerCase() ?? null;
  const cacheKey = `listPublishedArticlesByAuthor:${authorId}:${limit}:${offset}`;
  if (BYPASS_ARTICLE_CACHE) {
    return fetchPublishedArticlesByAuthor(authorId, limit, offset);
  }
  const cached = publicContentCache(
    () => fetchPublishedArticlesByAuthor(authorId, limit, offset),
    [cacheKey],
    {
      revalidate: 21600, // 6 hours
      tags: ["articles-index", tagSlug ? `author:${tagSlug}` : null].filter(Boolean) as string[]
    }
  );

  return cached();
}

const cachedGetChecklistPageBySlug = requestCache(publicContentCache(
  async (slug: string) => {
    const normalizedSlug = slug.trim().toLowerCase();
    const sb = supabaseAdmin();

    let page: ChecklistPage | null = null;

    // Prefer the view; fall back to the base table if needed
    const { data: viewPage, error: viewError } = await sb
      .from("checklist_pages_view")
      .select("*")
      .eq("slug", normalizedSlug)
      .eq("is_public", true)
      .maybeSingle();

    if (!viewError && viewPage) {
      page = viewPage as ChecklistPage;
    } else {
      const { data: tablePage, error: tableError } = await sb
        .from("checklist_pages")
        .select("*")
        .eq("slug", normalizedSlug)
        .eq("is_public", true)
        .maybeSingle();
      if (tableError) throw tableError;
      page = (tablePage as ChecklistPage) ?? null;
    }

    if (!page) return null;

    const { data: items, error: itemsError } = await sb
      .from("checklist_items")
      .select("*")
      .eq("page_id", (page as any).id)
      .order("section_code", { ascending: true });

    if (itemsError) throw itemsError;

    return {
      page,
      items: sortChecklistItems((items ?? []) as ChecklistItem[])
    };
  },
  ["getChecklistPageBySlug"],
  {
    revalidate: 1800,
    tags: ["checklists-index"]
  }
));

export async function getChecklistPageBySlug(
  slug: string
): Promise<{ page: ChecklistPage; items: ChecklistItem[] } | null> {
  return cachedGetChecklistPageBySlug(slug.trim().toLowerCase());
}

export type ChecklistSummaryRow = {
  id: string;
  slug: string;
  title: string;
  description_md?: string | null;
  seo_description?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  content_updated_at?: string | null;
  universe_id?: number | null;
  item_count?: number;
  leaf_item_count?: number;
  universe?: {
    display_name?: string | null;
    name?: string | null;
    icon_url?: string | null;
    thumbnail_urls?: unknown;
  } | null;
  items?: Array<{ count?: number }>;
};

export type EventsPageSummary = {
  id: string;
  universe_id: number;
  slug: string;
  title: string;
  meta_description?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  universe?: {
    display_name?: string | null;
    name?: string | null;
    icon_url?: string | null;
  } | null;
};

const cachedListPublishedChecklists = publicContentCache(
  async (limit: number, offset: number) => {
    const sb = supabaseAdmin();
    const { data, error } = await sb
      .from("checklist_pages_view")
      .select(
        "id, slug, title, description_md, seo_description, published_at, updated_at, created_at, content_updated_at, item_count, leaf_item_count, universe, universe_id"
      )
      .eq("is_public", true)
      .order("content_updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (!error && data) {
      return (data ?? []) as ChecklistSummaryRow[];
    }

    const { data: fallback, error: fallbackError } = await sb
      .from("checklist_pages")
      .select(
        `
          id,
          slug,
          title,
          description_md,
          seo_description,
          published_at,
          updated_at,
          created_at
        `
      )
      .eq("is_public", true)
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (fallbackError) throw fallbackError;

    return (fallback ?? []) as ChecklistSummaryRow[];
  },
  ["listPublishedChecklists"],
  {
    revalidate: 1800,
    tags: ["checklists-index"]
  }
);

export async function listPublishedChecklists(limit = 120, offset = 0): Promise<ChecklistSummaryRow[]> {
  const safeLimit = Math.max(1, limit);
  const safeOffset = Math.max(0, offset);
  return cachedListPublishedChecklists(safeLimit, safeOffset);
}

export async function listPublishedChecklistsPage(
  page: number,
  pageSize: number
): Promise<{ checklists: ChecklistSummaryRow[]; total: number }> {
  const safePage = normalizePositivePage(page);
  const safePageSize = Math.max(1, pageSize);
  const offset = (safePage - 1) * safePageSize;

  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      try {
        const { data, count, error, status } = await sb
          .from("checklist_pages_view")
          .select(
            "id, slug, title, description_md, seo_description, published_at, updated_at, created_at, item_count, leaf_item_count, universe, universe_id",
            { count: "exact" }
          )
          .eq("is_public", true)
          .order("updated_at", { ascending: false })
          .order("id", { ascending: true })
          .range(offset, offset + safePageSize - 1);

        if (error) {
          if (!isOutOfRangePaginationFailure(status, error)) throw error;
          const { count, error: countError } = await sb
            .from("checklist_pages_view")
            .select("id", { count: "exact", head: true })
            .eq("is_public", true);
          if (countError) throw countError;
          return { checklists: [], total: count ?? 0 };
        }
        const rows = (data ?? []) as ChecklistSummaryRow[];
        return { checklists: rows, total: count ?? rows.length };
      } catch (error: any) {
        if (isOutOfRangePaginationError(error)) {
          const { count, error: countError } = await sb
            .from("checklist_pages_view")
            .select("id", { count: "exact", head: true })
            .eq("is_public", true);
          if (countError) throw countError;
          return { checklists: [], total: count ?? 0 };
        }

        if (error?.code !== "42703") throw error;
        const { data: viewData, count: viewCount, error: viewError, status: viewStatus } = await sb
          .from("checklist_pages_view")
          .select(
            "id, slug, title, description_md, seo_description, published_at, updated_at, created_at, item_count, leaf_item_count, universe, universe_id",
            { count: "exact" }
          )
          .eq("is_public", true)
          .order("updated_at", { ascending: false })
          .order("id", { ascending: true })
          .range(offset, offset + safePageSize - 1);

        if (!viewError) {
          const rows = (viewData ?? []) as ChecklistSummaryRow[];
          return { checklists: rows, total: viewCount ?? rows.length };
        }

        if (isOutOfRangePaginationFailure(viewStatus, viewError)) {
          const { count, error: countError } = await sb
            .from("checklist_pages_view")
            .select("id", { count: "exact", head: true })
            .eq("is_public", true);
          if (countError) throw countError;
          return { checklists: [], total: count ?? 0 };
        }

        if (viewError?.code !== "42703") throw viewError;
        // Fallback for schemas missing view columns: include universe icon via join
        const { data, count, error: fallbackError, status: fallbackStatus } = await sb
          .from("checklist_pages")
          .select(
            `
              id,
              slug,
              title,
              published_at,
              updated_at,
              created_at,
              universe:roblox_universes(icon_url, thumbnail_urls, display_name, name),
              universe_id
            `,
            { count: "exact" }
          )
          .eq("is_public", true)
          .order("updated_at", { ascending: false })
          .order("id", { ascending: true })
          .range(offset, offset + safePageSize - 1);

        if (fallbackError) {
          if (!isOutOfRangePaginationFailure(fallbackStatus, fallbackError)) throw fallbackError;
          const { count: fallbackCount, error: countError } = await sb
            .from("checklist_pages")
            .select("id", { count: "exact", head: true })
            .eq("is_public", true);
          if (countError) throw countError;
          return { checklists: [], total: fallbackCount ?? 0 };
        }
        const rows = (data ?? []) as ChecklistSummaryRow[];
        return { checklists: rows, total: count ?? rows.length };
      }
    },
    [`listPublishedChecklistsPage:${safePage}:${safePageSize}`],
    {
      revalidate: 1800,
      tags: ["checklists-index"]
    }
  );

  return cached();
}

export async function listPublishedChecklistsByUniverseId(universeId: number, limit = 1): Promise<ChecklistSummaryRow[]> {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("checklist_pages_view")
    .select("id, slug, title, description_md, seo_description, published_at, updated_at, created_at, content_updated_at, item_count, leaf_item_count, universe, universe_id")
    .eq("is_public", true)
    .eq("universe_id", universeId)
    .order("content_updated_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as ChecklistSummaryRow[];
}

export async function getEventsPageByUniverseId(universeId: number): Promise<EventsPageSummary | null> {
  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      const { data, error } = await sb
        .from("events_pages")
        .select(
          "id, universe_id, slug, title, meta_description, published_at, created_at, updated_at, universe:roblox_universes(universe_id, display_name, name, icon_url)"
        )
        .eq("is_published", true)
        .eq("universe_id", universeId)
        .not("slug", "is", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data || !(data as { slug?: string | null }).slug) return null;
      const raw = data as EventsPageSummary & { universe?: EventsPageSummary["universe"] | EventsPageSummary["universe"][] };
      const universe = Array.isArray(raw.universe) ? raw.universe[0] ?? null : raw.universe ?? null;
      return { ...raw, universe };
    },
    [`eventsPageByUniverse:${universeId}`],
    {
      revalidate: 3600,
      tags: ["events-pages"]
    }
  );

  return cached();
}

export async function getCodePageBySlug(slug: string): Promise<CodePage | null> {
  return loadCodePageBySlug(slug.trim().toLowerCase());
}

/** Metadata and the page read the same code page, so one render loads it once. */
const loadCodePageBySlug = requestCache(async (normalizedSlug: string): Promise<CodePage | null> => {
  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      const { data, error } = await sb
        .from("code_pages")
        .select(`
          *,
          universe:roblox_universes(
            universe_id,
            slug,
            display_name,
            name,
            creator_name,
            creator_id,
            creator_type,
            social_links,
            icon_url,
            genre_l1,
            genre_l2,
            playing,
            visits,
            favorites,
            likes,
            dislikes,
            age_rating,
            desktop_enabled,
            mobile_enabled,
            tablet_enabled,
            console_enabled,
            vr_enabled,
            updated_at,
            description,
            game_description_md
          ),
          codes(*)
        `)
        .eq("slug", normalizedSlug)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;

      const codes = Array.isArray(data.codes) ? data.codes as Code[] : [];
      const latestActiveCodeAt = codes.reduce<string | null>((latest, code) => {
        if (code.status !== "active" || !code.first_seen_at) return latest;
        return latestTimestamp(latest, code.first_seen_at);
      }, null);

      return {
        ...data,
        codes,
        content_updated_at: latestTimestamp(data.updated_at, latestActiveCodeAt)
      } as CodePage;
    },
    [`getCodePageBySlug:${normalizedSlug}`],
    {
      revalidate: 21600, // 6 hours
      tags: ["codes-index", `code:${normalizedSlug}`]
    }
  );

  return cached();
});

const CODE_FIELDS =
  "id,code_page_id,code,status,rewards_text,level_requirement,is_new,posted_online,first_seen_at,last_seen_at";

/** Every code of a page. Reads the codes table itself: code_pages_view builds every code list before it filters. */
export const listCodesForCodePage = requestCache(async (codePageId: string): Promise<Code[]> => {
  const codes: Code[] = [];
  for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
    const { data, error } = await supabaseAdmin()
      .from("codes")
      .select(CODE_FIELDS)
      .eq("code_page_id", codePageId)
      .order("status", { ascending: true })
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + POSTGREST_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as Code[];
    codes.push(...page);
    if (page.length < POSTGREST_PAGE_SIZE) return codes;
  }
});

/**
 * Active codes of several code pages, newest first. Stops once every page's newest active code is
 * in the list, so it is usually one read and may leave out a page's older codes.
 */
export async function listActiveCodesForCodePageIds(codePageIds: string[]): Promise<Code[]> {
  const ids = Array.from(new Set(codePageIds.filter(Boolean)));
  if (!ids.length) return [];
  const missing = new Set(ids);
  const codes: Code[] = [];
  for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
    const { data, error } = await supabaseAdmin()
      .from("codes")
      .select(CODE_FIELDS)
      .in("code_page_id", ids)
      .eq("status", "active")
      .order("first_seen_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(offset, offset + POSTGREST_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as Code[];
    codes.push(...page);
    for (const code of page) missing.delete(code.code_page_id);
    if (!missing.size || page.length < POSTGREST_PAGE_SIZE) return codes;
  }
}

// ========================================
// Free Roblox Items Catalog
// ========================================

export type FreeItem = {
  asset_id: number;
  item_type: string;
  name: string;
  description: string | null;
  category: string;
  subcategory: string;
  creator_name: string;
  creator_id: number | null;
  creator_type: string | null;
  asset_type_id: number | null;
  favorite_count: number;
  price_robux: number;
  last_seen_at: string;
  created_at: string;
  roblox_url: string;
  thumbnail_url: string | null;
};

export type FreeItemsFilters = {
  category?: string;
  subcategory?: string;
  search?: string;
  sort?: 'featured' | 'newest' | 'popular' | 'updated';
};

type FreeItemRow = Omit<FreeItem, "thumbnail_url" | "roblox_url"> & {
  roblox_url: string | null;
};
/** What sorting, the featured mix and totals need from every free item. */
type FreeItemIndexRow = Pick<FreeItem, "asset_id" | "category" | "subcategory" | "favorite_count">;
type FeaturedFreeItemBucket = "accessories" | "clothing" | "body" | "animations" | "other";

type FreeItemThumbnailRow = {
  asset_id: number;
  size: string | null;
  format: string | null;
  state: string | null;
  image_url: string | null;
};

const FREE_ITEM_THUMBNAIL_SIZE = "420x420";
const FREE_ITEM_THUMBNAIL_FORMAT = "Png";
const FREE_ITEMS_SELECT_FIELDS =
  'asset_id, item_type, name, description, category, subcategory, creator_name, creator_id, creator_type, asset_type_id, favorite_count, price_robux, last_seen_at, created_at, roblox_url:raw_economy_json->>roblox_url';
const FREE_ITEM_INDEX_FIELDS = 'asset_id, category, subcategory, favorite_count';
const FREE_ITEM_INDEX_BATCH_SIZE = 1000;
const FEATURED_FREE_ITEM_PATTERN: FeaturedFreeItemBucket[] = [
  "accessories",
  "accessories",
  "clothing",
  "body",
  "accessories",
  "clothing",
  "body",
  "animations",
  "other"
];
const FEATURED_FREE_ITEM_BUCKET_ORDER: FeaturedFreeItemBucket[] = [
  "accessories",
  "clothing",
  "body",
  "animations",
  "other"
];

function getFreeItemThumbnailPriority(row: FreeItemThumbnailRow): number {
  let score = 0;
  if (row.image_url) score += 100;
  if (row.state === "Completed") score += 40;
  if (row.size === FREE_ITEM_THUMBNAIL_SIZE) score += 20;
  if (row.format === FREE_ITEM_THUMBNAIL_FORMAT) score += 10;
  return score;
}

function extractFreeItemRobloxUrl(row: { asset_id: number; item_type?: string | null; roblox_url?: string | null }) {
  if (row.roblox_url) {
    return row.roblox_url;
  }

  if (row.item_type === "Bundle" && Number.isFinite(row.asset_id)) {
    const bundleId = Math.abs(Math.trunc(row.asset_id));
    return `https://www.roblox.com/bundles/${bundleId}`;
  }

  return `https://www.roblox.com/catalog/${row.asset_id}`;
}

const HOUR_MS = 60 * 60 * 1000;
const FREE_ITEM_VERIFICATION_MAX_AGE_MS = 72 * HOUR_MS;

/** Starts on the hour, so every read in a render sends the same request and is shared. */
function getFreeItemVerificationCutoff(): string {
  const hour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  return new Date(hour - FREE_ITEM_VERIFICATION_MAX_AGE_MS).toISOString();
}

function applyFreeItemLibraryFilters<TQuery extends { eq: Function; not: Function; gte: Function }>(query: TQuery): TQuery {
  return query
    .eq('price_robux', 0)
    .eq('is_deleted', false)
    .eq('is_for_sale', true)
    .eq('has_resellers', false)
    .eq('lowest_resale_price_robux', 0)
    .eq('free_claimability', 'direct')
    .eq('free_verification_source', 'roblox')
    .gte('free_verified_at', getFreeItemVerificationCutoff())
    .not('name', 'is', null)
    .not('category', 'is', null)
    .not('subcategory', 'is', null)
    .not('favorite_count', 'is', null);
}

function createFreeItemsBaseQuery(sb: ReturnType<typeof supabaseAdmin>) {
  return applyFreeItemLibraryFilters(
    sb.from('roblox_catalog_items').select(FREE_ITEMS_SELECT_FIELDS, { count: 'exact' })
  );
}

function applyFreeItemsFilters(query: any, filters: FreeItemsFilters = {}) {
  let nextQuery = query;

  if (filters.category) {
    nextQuery = nextQuery.eq('category', filters.category);
  }

  if (filters.subcategory) {
    nextQuery = nextQuery.eq('subcategory', filters.subcategory);
  }

  const searchTerm = (filters.search ?? "").trim();
  if (searchTerm) {
    const pattern = quotePostgrestPattern(buildLoosePattern(searchTerm));
    const orParts = [
      `name.ilike.${pattern}`,
      `description.ilike.${pattern}`,
      `creator_name.ilike.${pattern}`
    ];
    if (/^\d+$/.test(searchTerm)) {
      orParts.unshift(`asset_id.eq.${searchTerm}`);
    }
    nextQuery = nextQuery.or(orParts.join(","));
  }

  return nextQuery;
}

function resolveFeaturedFreeItemBucket(category: string | null | undefined): FeaturedFreeItemBucket {
  const normalizedCategory = (category ?? "").trim().toLowerCase();
  if (normalizedCategory === "accessories") return "accessories";
  if (normalizedCategory === "clothing") return "clothing";
  if (normalizedCategory === "body") return "body";
  if (normalizedCategory === "avataranimations" || normalizedCategory === "animations") return "animations";
  return "other";
}

function wouldCreateFeaturedTriple(items: FreeItemIndexRow[], candidate: FreeItemIndexRow): boolean {
  if (items.length < 2) return false;

  const candidateBucket = resolveFeaturedFreeItemBucket(candidate.category);
  const lastBucket = resolveFeaturedFreeItemBucket(items[items.length - 1]?.category);
  const previousBucket = resolveFeaturedFreeItemBucket(items[items.length - 2]?.category);

  return candidateBucket === lastBucket && candidateBucket === previousBucket;
}

function pickFeaturedFallbackBucket(
  queues: Map<FeaturedFreeItemBucket, FreeItemIndexRow[]>,
  items: FreeItemIndexRow[]
): FeaturedFreeItemBucket | null {
  const availableBuckets = FEATURED_FREE_ITEM_BUCKET_ORDER.filter((bucket) => (queues.get(bucket)?.length ?? 0) > 0);
  if (!availableBuckets.length) return null;

  const validBuckets = availableBuckets.filter((bucket) => {
    const queue = queues.get(bucket);
    return queue?.[0] ? !wouldCreateFeaturedTriple(items, queue[0]) : false;
  });

  const candidateBuckets = validBuckets.length ? validBuckets : availableBuckets;
  return candidateBuckets.sort((left, right) => {
    const leftTopFavorite = queues.get(left)?.[0]?.favorite_count ?? 0;
    const rightTopFavorite = queues.get(right)?.[0]?.favorite_count ?? 0;
    if (leftTopFavorite !== rightTopFavorite) {
      return rightTopFavorite - leftTopFavorite;
    }
    return FEATURED_FREE_ITEM_BUCKET_ORDER.indexOf(left) - FEATURED_FREE_ITEM_BUCKET_ORDER.indexOf(right);
  })[0] ?? null;
}

function mixFeaturedFreeItems(items: FreeItemIndexRow[]): FreeItemIndexRow[] {
  const queues = new Map<FeaturedFreeItemBucket, FreeItemIndexRow[]>(
    FEATURED_FREE_ITEM_BUCKET_ORDER.map((bucket) => [bucket, []])
  );

  for (const item of items) {
    const bucket = resolveFeaturedFreeItemBucket(item.category);
    queues.get(bucket)?.push(item);
  }

  const mixedItems: FreeItemIndexRow[] = [];
  let patternIndex = 0;

  while (mixedItems.length < items.length) {
    let selectedBucket: FeaturedFreeItemBucket | null = null;

    for (let offset = 0; offset < FEATURED_FREE_ITEM_PATTERN.length; offset += 1) {
      const bucket = FEATURED_FREE_ITEM_PATTERN[(patternIndex + offset) % FEATURED_FREE_ITEM_PATTERN.length];
      const candidate = queues.get(bucket)?.[0];
      if (!candidate || wouldCreateFeaturedTriple(mixedItems, candidate)) {
        continue;
      }
      selectedBucket = bucket;
      patternIndex = (patternIndex + offset + 1) % FEATURED_FREE_ITEM_PATTERN.length;
      break;
    }

    if (!selectedBucket) {
      selectedBucket = pickFeaturedFallbackBucket(queues, mixedItems);
      if (!selectedBucket) break;
    }

    const nextItem = queues.get(selectedBucket)?.shift();
    if (!nextItem) break;
    mixedItems.push(nextItem);
  }

  return mixedItems;
}

/** Every matching free item, most favorited first, with only the fields that order and count them. */
async function fetchFreeItemIndex(filters: FreeItemsFilters = {}): Promise<FreeItemIndexRow[]> {
  const sb = supabaseAdmin();
  const readBatch = async (offset: number, includeCount = false) => {
    const select = sb.from('roblox_catalog_items');
    const base = includeCount
      ? select.select(FREE_ITEM_INDEX_FIELDS, { count: 'exact' })
      : select.select(FREE_ITEM_INDEX_FIELDS);
    const { data, count, error } = await applyFreeItemsFilters(applyFreeItemLibraryFilters(base), filters)
      .order('favorite_count', { ascending: false, nullsFirst: false })
      .order('asset_id', { ascending: true })
      .range(offset, offset + FREE_ITEM_INDEX_BATCH_SIZE - 1);
    if (error) throw error;
    return { rows: (data ?? []) as FreeItemIndexRow[], count: (count ?? 0) as number };
  };

  const first = await readBatch(0, true);
  const offsets: number[] = [];
  for (let offset = FREE_ITEM_INDEX_BATCH_SIZE; offset < first.count; offset += FREE_ITEM_INDEX_BATCH_SIZE) {
    offsets.push(offset);
  }
  const rest = await Promise.all(offsets.map((offset) => readBatch(offset)));
  return [first, ...rest].flatMap((batch) => batch.rows);
}

/** The whole free-item library. The featured list and the metadata of one page share this read. */
const loadFreeItemLibrary = requestCache(() => fetchFreeItemIndex());

type FreeItemFacetRow = { category: string; subcategory: string; item_count: number };

/** How many free items each category and subcategory pair has. Both menus of one page share this read. */
const loadFreeItemFacets = requestCache(publicContentCache(
  async (): Promise<FreeItemFacetRow[]> => {
    const { data, error } = await supabaseAdmin().rpc("get_free_roblox_items_facets", {
      p_cutoff: getFreeItemVerificationCutoff()
    });
    if (error) throw error;
    return (data ?? []) as FreeItemFacetRow[];
  },
  ["getFreeItemFacets:v1"],
  {
    revalidate: 7200, // 2 hours
    tags: ["free-items-catalog"]
  }
));

/** Adds up facet rows by one field, largest first. */
function sumFreeItemFacets(facets: FreeItemFacetRow[], field: "category" | "subcategory"): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const facet of facets) {
    const value = facet[field];
    if (value) counts.set(value, (counts.get(value) ?? 0) + facet.item_count);
  }
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

/** Loads the cards of one page in the order of `assetIds`. */
async function fetchFreeItemsByIds(assetIds: number[]): Promise<FreeItem[]> {
  if (!assetIds.length) return [];
  const [{ data, error }, thumbnailMap] = await Promise.all([
    supabaseAdmin().from('roblox_catalog_items').select(FREE_ITEMS_SELECT_FIELDS).in('asset_id', assetIds),
    loadFreeItemThumbnailUrls(assetIds)
  ]);
  if (error) throw error;
  const rowById = new Map(((data ?? []) as unknown as FreeItemRow[]).map((row) => [row.asset_id, row]));
  return assetIds.flatMap((assetId) => {
    const row = rowById.get(assetId);
    return row ? [decorateFreeItem(row, thumbnailMap)] : [];
  });
}

function decorateFreeItem(row: FreeItemRow, thumbnailMap: Map<number, string>): FreeItem {
  return {
    ...row,
    roblox_url: extractFreeItemRobloxUrl(row),
    thumbnail_url: thumbnailMap.get(row.asset_id) ?? null
  };
}

async function loadFreeItemThumbnailUrls(assetIds: number[]): Promise<Map<number, string>> {
  const normalizedAssetIds = Array.from(
    new Set(
      assetIds
        .filter((assetId) => Number.isFinite(assetId))
        .filter((assetId) => assetId !== 0)
        .map((assetId) => Math.trunc(assetId))
    )
  );

  if (!normalizedAssetIds.length) {
    return new Map();
  }

  const sb = supabaseAdmin();
  const bestThumbnailRows = new Map<number, FreeItemThumbnailRow>();
  const { data, error } = await sb
    .from("roblox_catalog_item_images")
    .select("asset_id, size, format, state, image_url")
    .in("asset_id", normalizedAssetIds)
    .not("image_url", "is", null);

  if (error) {
    console.error("Failed to load cached free item thumbnails", error);
  } else {
    for (const row of (data ?? []) as FreeItemThumbnailRow[]) {
      if (typeof row.asset_id !== "number" || typeof row.image_url !== "string" || row.image_url.length === 0) {
        continue;
      }

      const existingRow = bestThumbnailRows.get(row.asset_id);
      if (!existingRow || getFreeItemThumbnailPriority(row) > getFreeItemThumbnailPriority(existingRow)) {
        bestThumbnailRows.set(row.asset_id, row);
      }
    }
  }

  const thumbnailMap = new Map<number, string>();
  for (const [assetId, row] of bestThumbnailRows.entries()) {
    if (row.image_url) {
      thumbnailMap.set(assetId, row.image_url);
    }
  }

  return thumbnailMap;
}

async function fetchFreeItems(
  page: number,
  limit: number,
  filters: FreeItemsFilters = {}
): Promise<{ items: FreeItem[]; total: number }> {
  const offset = Math.max(0, (page - 1) * limit);
  const effectiveSort = filters.sort ?? 'featured';

  if (effectiveSort === 'featured') {
    // Only a text search needs SQL. Category lists come from the library this render already loads.
    const matchingRows = (filters.search ?? "").trim()
      ? await fetchFreeItemIndex(filters)
      : (await loadFreeItemLibrary()).filter(
        (row) =>
          (!filters.category || row.category === filters.category) &&
          (!filters.subcategory || row.subcategory === filters.subcategory)
      );
    const pageRows = mixFeaturedFreeItems(matchingRows).slice(offset, offset + limit);

    return {
      items: await fetchFreeItemsByIds(pageRows.map((item) => item.asset_id)),
      total: matchingRows.length
    };
  }

  const sb = supabaseAdmin();
  let query = applyFreeItemsFilters(createFreeItemsBaseQuery(sb), filters);

  // Apply sorting
  switch (effectiveSort) {
    case 'updated':
      query = query.order('last_seen_at', { ascending: false }).order('asset_id', { ascending: true });
      break;
    case 'newest':
      query = query.order('created_at', { ascending: false }).order('asset_id', { ascending: true });
      break;
    case 'popular':
    default:
      query = query.order('favorite_count', { ascending: false, nullsFirst: false }).order('asset_id', { ascending: true });
      break;
  }

  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;

  if (error) throw error;

  const items = (data ?? []) as unknown as FreeItemRow[];
  const thumbnailMap = await loadFreeItemThumbnailUrls(items.map((item) => item.asset_id));

  return {
    items: items.map((item) => decorateFreeItem(item, thumbnailMap)),
    total: count ?? 0
  };
}

export async function listFreeItems(
  page: number = 1,
  limit: number = 24,
  filters: FreeItemsFilters = {}
): Promise<{ items: FreeItem[]; total: number }> {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, Math.min(100, limit));

  const cached = publicContentCache(
    () => fetchFreeItems(safePage, safeLimit, filters),
    [`listFreeItems:v7:${safePage}:${safeLimit}:${JSON.stringify(filters)}`],
    {
      revalidate: 3600, // 1 hour
      tags: ['free-items-catalog']
    }
  );

  return cached();
}

export async function getFreeItemsCount(filters: FreeItemsFilters = {}): Promise<number> {
  const cached = publicContentCache(
    async () => {
      const sb = supabaseAdmin();
      let query = applyFreeItemLibraryFilters(
        sb
        .from('roblox_catalog_items')
        .select('asset_id', { count: 'exact', head: true })
      );

      if (filters.category) {
        query = query.eq('category', filters.category);
      }

      if (filters.subcategory) {
        query = query.eq('subcategory', filters.subcategory);
      }

      const searchTerm = (filters.search ?? "").trim();
      if (searchTerm) {
        const pattern = quotePostgrestPattern(buildLoosePattern(searchTerm));
        const orParts = [
          `name.ilike.${pattern}`,
          `description.ilike.${pattern}`,
          `creator_name.ilike.${pattern}`
        ];
        if (/^\d+$/.test(searchTerm)) {
          orParts.unshift(`asset_id.eq.${searchTerm}`);
        }
        query = query.or(orParts.join(","));
      }

      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },
    [`getFreeItemsCount:v4:${JSON.stringify(filters)}`],
    {
      revalidate: 3600, // 1 hour
      tags: ['free-items-catalog']
    }
  );

  return cached();
}

export async function getFreeItemCategories(): Promise<Array<{ category: string; count: number }>> {
  const facets = await loadFreeItemFacets();
  return sumFreeItemFacets(facets, "category").map(([category, count]) => ({ category, count }));
}

export async function getFreeItemSubcategories(category?: string): Promise<Array<{ subcategory: string; count: number }>> {
  const facets = (await loadFreeItemFacets()).filter((facet) => !category || facet.category === category);
  return sumFreeItemFacets(facets, "subcategory").map(([subcategory, count]) => ({ subcategory, count }));
}
