import "server-only";
import { publicContentCache } from "@/lib/public-content-cache";
import { supabaseAdmin } from "@/lib/supabase";
import { resolveGameCoverImage, resolveGameThumbnailImage } from "@/lib/game-images";

type GameRootRow = {
  id: string;
  namespace: string;
  parent_id: string | null;
  title: string;
  cover_image: string | null;
  hero_image: string | null;
};

type GameChecklistRow = {
  id: string;
  game_id: string;
  namespace: string;
  slug: string;
  title: string;
  seo_description: string | null;
  description_md: string | null;
  canonical_path: string;
  game_title: string | null;
  image: string | null;
  leaf_item_count: number | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  content_updated_at: string | null;
};

type GameQuizRow = {
  id: string;
  game_id: string;
  namespace: string;
  slug: string;
  title: string;
  meta_description: string | null;
  description_md: string | null;
  canonical_path: string;
  game_title: string | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type NonRobloxChecklistSummary = {
  id: string;
  namespace: string;
  slug: string;
  href: string;
  title: string;
  seoDescription: string | null;
  descriptionMd: string | null;
  gameName: string;
  gameLabel: string;
  coverImage: string | null;
  updatedAt: string | null;
  itemsCount: number | null;
};

export type NonRobloxQuizSummary = {
  id: string;
  namespace: string;
  slug: string;
  href: string;
  title: string;
  metaDescription: string | null;
  descriptionMd: string | null;
  gameName: string;
  gameLabel: string;
  coverImage: string | null;
  updatedAt: string | null;
};

async function fetchVisibleNonRobloxGames() {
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
  const gameById = new Map(visibleGames.map((game) => [game.id, game]));
  return { db, now, visibleGames, gameById, rootByNamespace };
}

const cachedNonRobloxChecklists = publicContentCache(
  async (): Promise<NonRobloxChecklistSummary[]> => {
    const { db, visibleGames, gameById, rootByNamespace } = await fetchVisibleNonRobloxGames();
    if (!visibleGames.length) return [];

    const ids = visibleGames.map((game) => game.id);
    const rows: GameChecklistRow[] = [];

    for (let start = 0; start < ids.length; start += 100) {
      for (let offset = 0;; offset += 500) {
        const { data, error } = await db
          .from("game_checklist_pages_view")
          .select(
            "id,game_id,namespace,slug,title,seo_description,description_md,canonical_path,game_title,image,leaf_item_count,published_at,created_at,updated_at,content_updated_at"
          )
          .in("game_id", ids.slice(start, start + 100))
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        rows.push(...((data ?? []) as GameChecklistRow[]));
        if (!data || data.length < 500) break;
      }
    }

    return rows
      .filter((row) => Boolean(row.canonical_path?.trim()) && Boolean(row.title?.trim()))
      .map((row) => {
        const game = gameById.get(row.game_id);
        const root = rootByNamespace.get(row.namespace);
        const coverImage =
          resolveGameThumbnailImage({ game_hero_image: row.image ?? game?.hero_image ?? root?.hero_image }) ||
          resolveGameCoverImage({ game_cover_image: game?.cover_image ?? root?.cover_image }) ||
          null;
        return {
          id: `game:${row.id}`,
          namespace: row.namespace,
          slug: row.slug,
          href: row.canonical_path,
          title: row.title,
          seoDescription: row.seo_description,
          descriptionMd: row.description_md,
          gameName: row.game_title || game?.title || root?.title || row.namespace,
          gameLabel: root?.title || game?.title || row.game_title || row.namespace,
          coverImage,
          updatedAt: row.content_updated_at ?? row.updated_at ?? row.published_at ?? row.created_at ?? null,
          itemsCount: typeof row.leaf_item_count === "number" ? row.leaf_item_count : null
        };
      });
  },
  ["non-roblox-checklists-directory-v1"],
  {
    revalidate: 1800,
    tags: ["checklists-index"]
  }
);

const cachedNonRobloxQuizzes = publicContentCache(
  async (): Promise<NonRobloxQuizSummary[]> => {
    const { db, now, visibleGames, gameById, rootByNamespace } = await fetchVisibleNonRobloxGames();
    if (!visibleGames.length) return [];

    const ids = visibleGames.map((game) => game.id);
    const rows: GameQuizRow[] = [];

    for (let start = 0; start < ids.length; start += 100) {
      for (let offset = 0;; offset += 500) {
        const { data, error } = await db
          .from("game_quiz_pages_view")
          .select(
            "id,game_id,namespace,slug,title,meta_description,description_md,canonical_path,game_title,published_at,created_at,updated_at"
          )
          .in("game_id", ids.slice(start, start + 100))
          .eq("is_published", true)
          .or(`published_at.is.null,published_at.lte.${now}`)
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        rows.push(...((data ?? []) as GameQuizRow[]));
        if (!data || data.length < 500) break;
      }
    }

    return rows
      .filter((row) => Boolean(row.canonical_path?.trim()) && Boolean(row.title?.trim()))
      .map((row) => {
        const game = gameById.get(row.game_id);
        const root = rootByNamespace.get(row.namespace);
        const coverImage =
          resolveGameThumbnailImage({ game_hero_image: game?.hero_image ?? root?.hero_image }) ||
          resolveGameCoverImage({ game_cover_image: game?.cover_image ?? root?.cover_image }) ||
          null;
        return {
          id: `game:${row.id}`,
          namespace: row.namespace,
          slug: row.slug,
          href: row.canonical_path,
          title: row.title,
          metaDescription: row.meta_description,
          descriptionMd: row.description_md,
          gameName: row.game_title || game?.title || root?.title || row.namespace,
          gameLabel: root?.title || game?.title || row.game_title || row.namespace,
          coverImage,
          updatedAt: row.updated_at ?? row.published_at ?? row.created_at ?? null
        };
      });
  },
  ["non-roblox-quizzes-directory-v1"],
  {
    revalidate: 21600,
    tags: ["quizzes-index"]
  }
);

export async function listPublishedNonRobloxChecklists(): Promise<NonRobloxChecklistSummary[]> {
  return cachedNonRobloxChecklists();
}

export async function listPublishedNonRobloxQuizzes(): Promise<NonRobloxQuizSummary[]> {
  return cachedNonRobloxQuizzes();
}
