import "server-only";
import { requestCache } from "./request-cache";
import { supabaseAdmin } from "./supabase";
import { getGameRoot, readDirectoryRows, type DirectoryTable } from "./game-registry";
import { gameLandingPath } from "./game-root-page";
import type { SharedGameGame } from "./shared-game-reader";
import type { GameMenu } from "./game-site-navigation";
import { getLiveSiteRoute } from "./site-route-page";

const PAGE_TABLES = ["wiki", "collection", "map", "checklist", "quiz", "article", "tool", "code", "catalog"] as const;
type PageKind = (typeof PAGE_TABLES)[number];
const PAGE_BATCH = 1000;
const MENU_GAME_FIELDS = "id,namespace,slug,kind,title,cover_image,hero_image";
type MenuGame = Pick<SharedGameGame, "id" | "namespace" | "slug" | "kind" | "title" | "cover_image" | "hero_image">;
type MenuPage = GameMenu["pages"][number] & { namespace: string };
type MenuRow = { namespace: string; game_id: string; title: string; canonical_path: string };

async function readMenuRows(kind: PageKind, namespace?: string, gameId?: string): Promise<MenuRow[]> {
  const table: DirectoryTable = `game_${kind}_pages_view`;
  if (namespace) {
    // One game's pages are also listed in its sidebar, so use the read that page already makes.
    const rows = await readDirectoryRows(table, namespace, gameId ?? null);
    // That read is a single batch. A full batch may be cut off, so page through it below instead.
    if (rows.length < PAGE_BATCH) {
      return rows.map(row => ({ namespace, game_id: row.game_id, title: row.title, canonical_path: row.canonical_path }))
        .sort((a, b) => a.canonical_path.localeCompare(b.canonical_path, "en"));
    }
  }
  const pages: MenuRow[] = [];
  for (let offset = 0;; offset += PAGE_BATCH) {
    let query = supabaseAdmin().from(table).select("namespace,game_id,title,canonical_path");
    if (namespace) query = query.eq("namespace", namespace);
    if (gameId) query = query.eq("game_id", gameId);
    if (kind !== "checklist") query = query.eq("is_published", true);
    if (kind === "collection") query = query.not("published_dataset_id", "is", null);
    const { data, error } = await query.order("canonical_path").range(offset, offset + PAGE_BATCH - 1);
    if (error) throw error;
    pages.push(...((data ?? []) as MenuRow[]));
    if ((data ?? []).length < PAGE_BATCH) return pages;
  }
}

/** Every published page, grouped by kind and then by path. */
async function readMenuPages(includeCollections: boolean, namespace?: string, gameId?: string): Promise<MenuPage[]> {
  const kinds = PAGE_TABLES.filter(kind => includeCollections || kind !== "collection");
  const groups = await Promise.all(kinds.map(async kind => (await readMenuRows(kind, namespace, gameId))
    .map(row => ({ namespace: row.namespace, kind, gameId: row.game_id, title: row.title, href: row.canonical_path }))));
  return groups.flat();
}

function menuForRoot(root: MenuGame): GameMenu {
  return { namespace: root.namespace, title: root.title, href: gameLandingPath(root), image: root.cover_image || root.hero_image || "/Bloxodes.png", pages: [] };
}

export const listGameMenus = requestCache(async (namespace?: string, gameId?: string, includeCollections = true): Promise<GameMenu[]> => {
  // Roblox games have their own menus.
  if (namespace === "roblox") return [];
  let roots = supabaseAdmin().from("games").select(MENU_GAME_FIELDS).is("parent_id", null).eq("is_published", true);
  if (namespace) roots = roots.eq("namespace", namespace);
  const [{ data, error }, pages] = await Promise.all([roots.order("title"), readMenuPages(includeCollections, namespace, gameId)]);
  if (error) throw error;
  const menus = ((data ?? []) as MenuGame[]).filter(root => root.namespace !== "roblox").map(menuForRoot);
  const byNamespace = new Map<string, GameMenu>();
  for (const menu of menus) if (!byNamespace.has(menu.namespace)) byNamespace.set(menu.namespace, menu);
  for (const page of pages) byNamespace.get(page.namespace)?.pages.push(page);
  return menus;
});
export async function listGameCards() {
  return (await listGameMenus()).slice().sort((a, b) => b.pages.length - a.pages.length || a.title.localeCompare(b.title));
}

/** Called only for requests marked as games by the server's published URL policy. */
export const getGameMenuForPath = requestCache(async (path: string): Promise<GameMenu | null> => {
  try {
    const route = await getLiveSiteRoute(path);
    if (route?.source !== "game" || !route.game_id) return null;
    const { data, error } = await supabaseAdmin().from("games")
      .select(MENU_GAME_FIELDS).eq("id", route.game_id).eq("is_published", true).maybeSingle();
    const game = data as MenuGame | null;
    if (error || !game || game.namespace === "roblox") return null;
    const isFranchise = game.kind === "franchise";
    // The page has already loaded its root, its route and its sidebar rows, so these reads are shared.
    const [root, pages] = await Promise.all([
      getGameRoot(game.namespace),
      readMenuPages(false, game.namespace, isFranchise ? undefined : game.id)
    ]);
    if (!root) return null;
    const menu = { ...menuForRoot(root), pages };
    // Individual games get their own title and home, with no sibling page lists.
    return isFranchise ? menu : { ...menu, title: game.title, href: gameLandingPath(game) };
  } catch {
    return null;
  }
});
