import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import { codePageLinkSlugs, unlinkMissingCodePages } from "@/lib/code-page-interlinks";

/**
 * Keeps only links to live code pages in a code page's related-codes copy.
 * A /codes/<slug> URL is live when a published Roblox code page or a published
 * shared-game code page owns it. If the check fails, the copy is returned as
 * stored; the next render checks again.
 */
export async function keepLiveCodePageLinks(markdown: string): Promise<string> {
  const slugs = codePageLinkSlugs(markdown);
  if (!slugs.length) return markdown;
  try {
    const sb = supabaseAdmin();
    const roblox = await sb.from("code_pages").select("slug").eq("is_published", true).in("slug", slugs);
    if (roblox.error) throw roblox.error;
    const live = new Set((roblox.data ?? []).map((row) => String(row.slug).toLowerCase()));
    const rest = slugs.filter((slug) => !live.has(slug));
    if (rest.length) {
      const shared = await sb
        .from("game_code_pages_view")
        .select("canonical_path")
        .eq("is_published", true)
        .in("canonical_path", rest.map((slug) => `/codes/${slug}`));
      if (shared.error) throw shared.error;
      for (const row of shared.data ?? []) live.add(String(row.canonical_path).replace(/^\/codes\//, "").toLowerCase());
    }
    return unlinkMissingCodePages(markdown, live);
  } catch {
    console.error("[codes] Related code page check failed; keeping the stored links.");
    return markdown;
  }
}
