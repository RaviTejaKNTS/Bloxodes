import { catalogRangeTotal } from "@/lib/catalog-pagination";
import { resolveModifiedAt } from "@/lib/content-dates";
import { gameImageUrl, resolveGameCoverImage, resolveGameThumbnailImage } from "@/lib/game-images";
import { getMinecraftToolCover } from "@/lib/minecraft-tools/covers";
import { publicContentCache } from "@/lib/public-content-cache";
import { requestCache } from "@/lib/request-cache";
import { supabaseAdmin } from "@/lib/supabase";

export type ToolFaqEntry = { q: string; a: string };

export type ToolContent = {
  id?: string;
  code: string;
  title: string;
  seo_title: string;
  meta_description: string;
  intro_md: string;
  how_it_works_md: string;
  description_json: Record<string, string>;
  faq_json: ToolFaqEntry[];
  universe_id?: number | null;
  cta_label?: string | null;
  cta_url?: string | null;
  schema_ld_json?: unknown;
  thumb_url?: string | null;
  universe?: {
    icon_url?: string | null;
    thumbnail_urls?: unknown;
    display_name?: string | null;
    name?: string | null;
  } | null;
  is_published: boolean;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
  content_updated_at?: string | null;
};

const TOOL_SELECT_FIELDS =
  "id, code, title, seo_title, meta_description, intro_md, how_it_works_md, description_json, faq_json, universe_id, cta_label, cta_url, schema_ld_json, thumb_url, is_published, published_at, created_at, updated_at, content_updated_at";
const TOOL_INDEX_FIELDS_VIEW =
  "id, code, title, seo_title, meta_description, intro_md, thumb_url, universe_id, published_at, created_at, updated_at, content_updated_at, universe:roblox_universes(icon_url, thumbnail_urls, display_name, name)";
const TOOL_INDEX_FIELDS_BASE =
  "id, code, title, seo_title, meta_description, intro_md, thumb_url, universe_id, published_at, created_at, updated_at, universe:roblox_universes(icon_url, thumbnail_urls, display_name, name)";

/** Metadata and the page read the same tool, so one render loads it once. */
export const getToolContent = requestCache(async (code: string): Promise<ToolContent | null> => {
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("tools_view")
    .select(TOOL_SELECT_FIELDS)
    .eq("code", code)
    .eq("is_published", true)
    .maybeSingle();

  if (error && !["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code)) throw error;

  if (!error && data) {
    return data as ToolContent;
  }

  // Fallback to the base table with a safe field set (no content_updated_at)
  const { data: fallback, error: fallbackError } = await supabase
    .from("tools")
    .select(
      "id, code, title, seo_title, meta_description, intro_md, how_it_works_md, description_json, faq_json, cta_label, cta_url, schema_ld_json, thumb_url, is_published, published_at, created_at, updated_at"
    )
    .eq("code", code)
    .eq("is_published", true)
    .maybeSingle();

  if (fallbackError) {
    console.error("Error fetching tool content", fallbackError);
    throw fallbackError;
  }

  return (fallback as ToolContent) ?? null;
});

export async function getToolContentWithDevFallback(code: string): Promise<ToolContent | null> {
  const publishedTool = await getToolContent(code);
  if (publishedTool || process.env.NODE_ENV === "production") {
    return publishedTool;
  }

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("tools")
    .select(
      "id, code, title, seo_title, meta_description, intro_md, how_it_works_md, description_json, faq_json, universe_id, cta_label, cta_url, schema_ld_json, thumb_url, is_published, published_at, created_at, updated_at"
    )
    .eq("code", code)
    .maybeSingle();

  if (error) {
    console.error("Error fetching tool content with dev fallback", error);
    throw error;
  }

  return (data as ToolContent | null) ?? null;
}

export type ToolListEntry = Pick<
  ToolContent,
  "id" | "code" | "title" | "seo_title" | "meta_description" | "intro_md" | "thumb_url" | "published_at" | "universe_id" | "universe"
> & { created_at?: string; updated_at?: string; content_updated_at?: string | null };

export type ToolDirectoryEntry = ToolListEntry & {
  href?: string;
  gameLabel?: string;
};

type GameRootRow = {
  id: string;
  namespace: string;
  parent_id: string | null;
  title: string;
  cover_image: string | null;
  hero_image: string | null;
};

type GameToolRow = {
  id: string;
  game_id: string;
  namespace: string;
  slug: string;
  code: string;
  title: string;
  seo_title: string | null;
  meta_description: string | null;
  intro_md: string | null;
  thumb_url: string | null;
  canonical_path: string;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
};

function toolTimestampOf(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

const TOOL_READ_PAGE_SIZE = 500;

async function readAllPages<T>(
  readPage: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0;; offset += TOOL_READ_PAGE_SIZE) {
    const { data, error } = await readPage(offset, offset + TOOL_READ_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < TOOL_READ_PAGE_SIZE) return rows;
  }
}

async function fetchPublishedNonRobloxTools(): Promise<ToolDirectoryEntry[]> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  // Both reads start together. Tools of hidden games are dropped below, where
  // the list of visible games is known.
  const [games, toolRows] = await Promise.all([
    readAllPages<GameRootRow>((from, to) => db
      .from("games")
      .select("id,namespace,parent_id,title,cover_image,hero_image")
      .eq("is_published", true)
      .or(`published_at.is.null,published_at.lte.${now}`)
      .order("id")
      .range(from, to)),
    readAllPages<GameToolRow>((from, to) => db
      .from("game_tool_pages_view")
      .select(
        "id,game_id,namespace,slug,code,title,seo_title,meta_description,intro_md,thumb_url,canonical_path,published_at,created_at,updated_at,content_updated_at"
      )
      .eq("is_published", true)
      .or(`published_at.is.null,published_at.lte.${now}`)
      .order("id")
      .range(from, to))
  ]);

  const rootByNamespace = new Map<string, GameRootRow>();
  for (const game of games) {
    if (!game.parent_id && game.namespace !== "roblox") {
      rootByNamespace.set(game.namespace, game);
    }
  }

  const gameById = new Map(
    games
      .filter((game) => game.namespace !== "roblox" && rootByNamespace.has(game.namespace))
      .map((game) => [game.id, game])
  );
  const rows = toolRows.filter((row) => gameById.has(row.game_id));

  return rows
    .filter((row) => Boolean(row.canonical_path?.trim()) && Boolean(row.title?.trim()))
    .map((row) => {
      const game = gameById.get(row.game_id);
      const root = rootByNamespace.get(row.namespace);
      const minecraftCover = row.namespace === "minecraft" ? getMinecraftToolCover(row.slug) : null;
      const thumb =
        minecraftCover ||
        gameImageUrl(row.thumb_url) ||
        resolveGameThumbnailImage({ game_hero_image: game?.hero_image ?? root?.hero_image }) ||
        resolveGameCoverImage({ game_cover_image: game?.cover_image ?? root?.cover_image }) ||
        null;

      return {
        id: `game:${row.id}`,
        code: row.slug || row.code,
        title: row.title,
        seo_title: row.seo_title ?? row.title,
        meta_description: row.meta_description ?? "",
        intro_md: row.intro_md ?? "",
        thumb_url: thumb,
        published_at: row.published_at,
        created_at: row.created_at ?? undefined,
        updated_at: row.updated_at ?? undefined,
        content_updated_at: row.content_updated_at,
        href: row.canonical_path,
        gameLabel: root?.title || game?.title || row.namespace
      };
    });
}

const cachedListPublishedTools = publicContentCache(
  async () => {
    const supabase = supabaseAdmin();
    const { data, error } = await supabase
      .from("tools_view")
      .select(TOOL_INDEX_FIELDS_VIEW)
      .eq("is_published", true)
      .order("content_updated_at", { ascending: false })
      .order("id", { ascending: true });

    if (error && !["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code)) throw error;

    if (!error && data) {
      return (data ?? []) as ToolListEntry[];
    }

    const { data: fallback, error: fallbackError } = await supabase
      .from("tools")
      .select(TOOL_INDEX_FIELDS_BASE)
      .eq("is_published", true)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true });

    if (fallbackError) {
      console.error("Error fetching tools index", fallbackError);
      throw fallbackError;
    }

    return (fallback ?? []) as ToolListEntry[];
  },
    ["listPublishedTools"],
    {
      revalidate: 3600,
      tags: ["tools-index"]
    }
  );

export async function listPublishedTools(): Promise<ToolListEntry[]> {
  return cachedListPublishedTools();
}

const cachedListAllPublishedTools = publicContentCache(
  async (): Promise<ToolDirectoryEntry[]> => {
    const [robloxTools, nonRobloxTools] = await Promise.all([
      listPublishedTools(),
      fetchPublishedNonRobloxTools()
    ]);

    const merged = new Map<string, ToolDirectoryEntry>();
    for (const tool of robloxTools) {
      const href = `/tools/${tool.code}`;
      merged.set(href, {
        ...tool,
        href,
        gameLabel: "Roblox"
      });
    }
    for (const tool of nonRobloxTools) {
      const href = tool.href ?? `/tools/${tool.code}`;
      if (!merged.has(href)) {
        merged.set(href, tool);
      }
    }

    return [...merged.values()].sort(
      (a, b) =>
        toolTimestampOf(resolveModifiedAt(b)) - toolTimestampOf(resolveModifiedAt(a)) ||
        a.title.localeCompare(b.title)
    );
  },
  ["listAllPublishedTools-v1"],
  {
    revalidate: 3600,
    tags: ["tools-index"]
  }
);

export async function listAllPublishedTools(): Promise<ToolDirectoryEntry[]> {
  return cachedListAllPublishedTools();
}

export async function listAllPublishedToolsPage(
  page: number,
  pageSize: number
): Promise<{ tools: ToolDirectoryEntry[]; total: number; totalPages: number; latestUpdatedAt: string | null }> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const safePageSize = Math.max(1, pageSize);
  const allTools = await cachedListAllPublishedTools();
  const total = allTools.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const offset = (safePage - 1) * safePageSize;
  const tools = allTools.slice(offset, offset + safePageSize);
  const latestUpdatedAt = allTools.length ? resolveModifiedAt(allTools[0]) : null;
  return { tools, total, totalPages, latestUpdatedAt };
}

export async function listPublishedToolsPage(
  page: number,
  pageSize: number
): Promise<{ tools: ToolListEntry[]; total: number }> {
  const safePage = Number.isFinite(page) && page > 0 ? page : 1;
  const safePageSize = Math.max(1, pageSize);
  const offset = (safePage - 1) * safePageSize;

  const cached = publicContentCache(
    async () => {
      const supabase = supabaseAdmin();
      const { data, error, count } = await supabase
        .from("tools_view")
        .select(TOOL_INDEX_FIELDS_VIEW, { count: "exact" })
        .eq("is_published", true)
        .order("content_updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + safePageSize - 1);

      // A page past the end is a valid empty page; the route turns it into a 404.
      const rangeTotal = catalogRangeTotal(error, offset, count ?? null);
      if (rangeTotal !== null) return { tools: [], total: rangeTotal };
      if (error && !["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code)) throw error;

      if (!error && data) {
        return { tools: (data ?? []) as ToolListEntry[], total: count ?? data.length };
      }

      const { data: fallback, error: fallbackError, count: fallbackCount } = await supabase
        .from("tools")
        .select(TOOL_INDEX_FIELDS_BASE, { count: "exact" })
        .eq("is_published", true)
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + safePageSize - 1);

      const fallbackRangeTotal = catalogRangeTotal(fallbackError, offset, fallbackCount ?? null);
      if (fallbackRangeTotal !== null) return { tools: [], total: fallbackRangeTotal };
      if (fallbackError) {
        console.error("Error fetching tools index", fallbackError);
        throw fallbackError;
      }

      return { tools: (fallback ?? []) as ToolListEntry[], total: fallbackCount ?? (fallback ?? []).length };
    },
    [`listPublishedToolsPage:${safePage}:${safePageSize}`],
    {
      revalidate: 3600,
      tags: ["tools-index"]
    }
  );

  return cached();
}

export async function listPublishedToolsByUniverseId(
  universeId: number,
  limit = 3
): Promise<ToolListEntry[]> {
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("tools_view")
    .select(TOOL_INDEX_FIELDS_VIEW)
    .eq("is_published", true)
    .eq("universe_id", universeId)
    .order("content_updated_at", { ascending: false })
    .limit(limit);

  if (error && !["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code)) throw error;

  if (!error && data) {
    return (data ?? []) as ToolListEntry[];
  }

  const { data: fallback } = await supabase
    .from("tools")
    .select(TOOL_INDEX_FIELDS_BASE)
    .eq("is_published", true)
    .eq("universe_id", universeId)
    .order("updated_at", { ascending: false })
    .limit(limit);

  return (fallback ?? []) as ToolListEntry[];
}
