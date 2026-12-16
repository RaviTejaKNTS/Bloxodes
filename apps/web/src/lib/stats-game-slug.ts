import type { SupabaseClient } from "@supabase/supabase-js";
import { statsUniverseSlug } from "@/lib/slug";

// One rule for which row a /stats/games/<slug> URL means and what its canonical
// slug is. The page (lib/stats.ts) and the proxy redirect both use it, so they
// can never disagree and send a reader in a loop.

export type StatsGameSlugRow = { universe_id: number; slug: string | null; name: string | null };

export const STATS_GAMES_PATH = "/stats/games";

/** Canonical slug: the stored slug (or name) plus the universe ID, e.g. "slime-rng-9792947201". */
export function statsGameCanonicalSlug(row: StatsGameSlugRow): string {
  return statsUniverseSlug(row.slug?.trim() || row.name || "roblox-game", row.universe_id);
}

export function parseStatsUniverseIdSlug(slug: string): number | null {
  const match = slug.trim().match(/(?:^|-)(\d+)$/);
  if (!match) return null;
  const universeId = Number(match[1]);
  return Number.isSafeInteger(universeId) && universeId > 0 ? universeId : null;
}

/**
 * Finds the game a stats URL slug points at. A trailing universe ID wins; then
 * an exact stored slug, most visited first. The current index is read before
 * roblox_universes, as it has the fresher row for indexed games.
 */
export async function loadStatsGameRowBySlug<Row>(
  sb: SupabaseClient,
  slug: string,
  fields: { index: string; universe: string }
): Promise<Row | null> {
  const parsedUniverseId = parseStatsUniverseIdSlug(slug);
  const numericSlug = Number(slug);

  if (parsedUniverseId || Number.isFinite(numericSlug)) {
    const indexed = await sb
      .from("stats_game_current_index")
      .select(fields.index)
      .eq("universe_id", parsedUniverseId ?? numericSlug)
      .limit(1)
      .maybeSingle();
    if (!indexed.error && indexed.data) return indexed.data as unknown as Row;

    const { data, error } = await sb
      .from("roblox_universes")
      .select(fields.universe)
      .eq("universe_id", parsedUniverseId ?? numericSlug)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (data) return data as unknown as Row;
  }

  const indexed = await sb
    .from("stats_game_current_index")
    .select(fields.index)
    .eq("slug", slug)
    .order("visits", { ascending: false, nullsFirst: false })
    .order("playing", { ascending: false, nullsFirst: false })
    .order("last_stats_refreshed_at", { ascending: false, nullsFirst: false })
    .order("universe_id", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!indexed.error && indexed.data) return indexed.data as unknown as Row;

  const { data, error } = await sb
    .from("roblox_universes")
    .select(fields.universe)
    .eq("slug", slug)
    .order("visits", { ascending: false, nullsFirst: false })
    .order("playing", { ascending: false, nullsFirst: false })
    .order("last_stats_refreshed_at", { ascending: false, nullsFirst: false })
    .order("universe_id", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? (data as unknown as Row) : null;
}

const SLUG_FIELDS = "universe_id,slug,name";

/** The slug from /stats/games/<slug>, or null for any other path. */
export function statsGameSlugFromPath(pathname: string): string | null {
  const match = /^\/stats\/games\/([^/]+)$/.exec(pathname);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]).trim();
    return slug || null;
  } catch {
    return null;
  }
}

export const STATS_GAME_REDIRECT_TTL = 15 * 60_000;
export const STATS_GAME_REDIRECT_TIMEOUT = 1_500;
const STATS_GAME_REDIRECT_MAX_ENTRIES = 20_000;

type CachedTarget = { target: string | null; expires: number };

/**
 * Old and renamed stats slugs redirect here, in the proxy, instead of in the
 * ISR page. Next 16.2 caches a page's redirect together with its Location
 * header: the first (MISS) response repeats Location and later cached
 * responses can lose it. A proxy response never enters that cache.
 *
 * `resolve(slug)` gives the canonical slug when the URL should redirect, and
 * null when it is already canonical, unknown (the page returns 404), or the
 * lookup failed or took too long (the page renders with a canonical tag).
 * Answers are kept per slug for 15 minutes, so a cached page costs no query.
 * After that the old answer is still used while a fresh lookup runs in the
 * background, so only the first request for a slug ever waits.
 */
export function createStatsGameRedirectResolver(
  load: (slug: string) => Promise<StatsGameSlugRow | null>,
  options: { now?: () => number; ttl?: number; timeout?: number; maxEntries?: number } = {}
) {
  const now = options.now ?? Date.now;
  const ttl = options.ttl ?? STATS_GAME_REDIRECT_TTL;
  const timeout = options.timeout ?? STATS_GAME_REDIRECT_TIMEOUT;
  const maxEntries = options.maxEntries ?? STATS_GAME_REDIRECT_MAX_ENTRIES;
  const cache = new Map<string, CachedTarget>();
  const pending = new Map<string, Promise<string | null>>();

  function remember(slug: string, target: string | null) {
    cache.delete(slug);
    if (cache.size >= maxEntries) cache.delete(cache.keys().next().value as string);
    cache.set(slug, { target, expires: now() + ttl });
  }

  function lookup(slug: string): Promise<string | null> {
    return Promise.resolve().then(() => load(slug)).then(
      (row) => {
        const canonical = row ? statsGameCanonicalSlug(row) : null;
        const target = canonical && canonical !== slug ? canonical : null;
        remember(slug, target);
        return target;
      },
      () => {
        // Transport errors may contain credentials; log only our own message.
        console.error("[stats-redirect] Stats slug lookup failed; serving the page without a redirect.");
        return null;
      }
    );
  }

  // A slow lookup keeps running after the deadline, so the next request for
  // the same slug gets the cached answer instead of starting another query.
  async function withDeadline(work: Promise<string | null>): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeout);
    });
    try {
      return await Promise.race([work, deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async resolve(slug: string, background?: (work: Promise<unknown>) => void): Promise<string | null> {
      const cached = cache.get(slug);
      if (cached && cached.expires > now()) return cached.target;
      let work = pending.get(slug);
      if (!work) {
        work = lookup(slug);
        pending.set(slug, work);
        void work.finally(() => pending.delete(slug));
      }
      if (!cached) return withDeadline(work);
      // lookup() never rejects, and a failed one keeps the old answer.
      background?.(work);
      return cached.target;
    }
  };
}

export function loadStatsGameSlugRow(sb: SupabaseClient, slug: string) {
  return loadStatsGameRowBySlug<StatsGameSlugRow>(sb, slug, { index: SLUG_FIELDS, universe: SLUG_FIELDS });
}
