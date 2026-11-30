import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Rebuild the stored music artist and genre lists from roblox_music_ids.
 * Every script that adds songs or changes an artist or genre calls this when
 * it finishes, including after a failure, since a partial run may have written
 * rows. A failed refresh sets a non-zero exit code; pages keep the last list.
 */
export async function refreshMusicOptionLists(): Promise<void> {
  try {
    const { error } = await supabaseAdmin().rpc("refresh_roblox_music_option_lists");
    if (error) throw new Error(error.message);
    console.log("Refreshed music artist and genre lists.");
  } catch (error) {
    console.error(`Music artist and genre list refresh failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
