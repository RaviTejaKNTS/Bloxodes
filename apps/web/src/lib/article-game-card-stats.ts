import type { SupabaseClient } from "@supabase/supabase-js";
import type { RenderableArticleContentBlock } from "@/lib/article-blocks";
import { supabaseAdmin } from "@/lib/supabase";
import { STATS_GAMES_PATH, statsGameCanonicalSlug, type StatsGameSlugRow } from "@/lib/stats-game-slug";

const STATS_GAME_PATH = /^\/stats\/games\/[^/]+\/?$/i;

function parseBloxodesStatsGameUrl(url: string | undefined): { search: string; hash: string } | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;
  try {
    const parsed = trimmed.startsWith("/")
      ? new URL(trimmed, "https://bloxodes.com")
      : new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== "bloxodes.com" && host !== "www.bloxodes.com") return null;
    if (!STATS_GAME_PATH.test(parsed.pathname)) return null;
    return { search: parsed.search, hash: parsed.hash };
  } catch {
    return null;
  }
}

/** True for a Bloxodes /stats/games/<slug> link, root-relative or absolute. */
export function isBloxodesStatsGameUrl(url: string | undefined): url is string {
  return parseBloxodesStatsGameUrl(url) !== null;
}

const SLUG_FIELDS = "universe_id,slug,name";

async function loadRows(sb: SupabaseClient, table: string, ids: number[]): Promise<StatsGameSlugRow[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from(table).select(SLUG_FIELDS).in("universe_id", ids);
  if (error) throw error;
  return (data ?? []) as unknown as StatsGameSlugRow[];
}

/**
 * Points every roblox-game-card "View stats" link at the game's canonical
 * /stats/games/<slug>-<id> URL, so stored links never 308. A card whose
 * universe is in neither stats table loses its stats link instead of linking
 * to a 404. If a lookup fails, the stored links are kept as they are.
 */
export async function resolveArticleGameCardStats(
  blocks: RenderableArticleContentBlock[],
  sb: () => SupabaseClient = supabaseAdmin
): Promise<RenderableArticleContentBlock[]> {
  const ids = new Set<number>();
  for (const block of blocks) {
    if (block.kind === "roblox-game-card" && isBloxodesStatsGameUrl(block.data.statsUrl)) ids.add(block.data.universeId);
  }
  if (!ids.size) return blocks;

  const rows = new Map<number, StatsGameSlugRow>();
  try {
    const client = sb();
    for (const row of await loadRows(client, "stats_game_current_index", [...ids])) rows.set(Number(row.universe_id), row);
    const remaining = [...ids].filter((id) => !rows.has(id));
    for (const row of await loadRows(client, "roblox_universes", remaining)) rows.set(Number(row.universe_id), row);
  } catch {
    // Transport errors may contain credentials; log only our own message.
    console.error("[article-game-card] Stats link lookup failed; keeping stored stats links.");
    return blocks;
  }

  return blocks.map((block) => {
    if (block.kind !== "roblox-game-card") return block;
    const parsed = parseBloxodesStatsGameUrl(block.data.statsUrl);
    if (!parsed) return block;
    const row = rows.get(block.data.universeId);
    const statsUrl = row ? `${STATS_GAMES_PATH}/${statsGameCanonicalSlug(row)}${parsed.search}${parsed.hash}` : undefined;
    return { ...block, data: { ...block.data, statsUrl } };
  });
}
