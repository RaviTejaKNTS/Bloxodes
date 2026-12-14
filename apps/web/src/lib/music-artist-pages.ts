import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import { musicOptionSlug, withMusicArtistPages } from "@/lib/music-option-slug";

/**
 * Marks which song artists have a page in roblox_music_artists_view, with one
 * query for the whole page of songs. If the check fails, no artist is linked:
 * plain text is better than a link that may 404.
 */
export async function markMusicArtistPages<T extends { artist: string | null }>(
  rows: T[]
): Promise<Array<T & { artist_has_page: boolean }>> {
  const slugs = Array.from(new Set(rows.map((row) => musicOptionSlug(row.artist)).filter(Boolean)));
  if (!slugs.length) return withMusicArtistPages(rows, new Set());
  try {
    const { data, error } = await supabaseAdmin()
      .from("roblox_music_artists_view")
      .select("slug")
      .in("slug", slugs);
    if (error) throw error;
    return withMusicArtistPages(rows, new Set((data ?? []).map((row) => String(row.slug))));
  } catch {
    console.error("[music-ids] Artist page check failed; showing artist names without links.");
    return withMusicArtistPages(rows, new Set());
  }
}
