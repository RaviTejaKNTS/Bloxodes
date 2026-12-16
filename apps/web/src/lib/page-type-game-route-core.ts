import "server-only";
import { cache } from "react";
import { getLiveSiteRoute } from "./site-route-page";
import { supabaseAdmin } from "./supabase";

// Keep this file free of components and styles. Every page-type route imports it,
// so anything rendered from here would ship to all of them.

/** One memoized live registry read; called only after the Roblox reader misses. */
export const resolvePageTypeNamespace = cache(async (path: string): Promise<string | null> => {
  try {
    const basePath = path.replace(/\/page\/[1-9]\d*$/, "");
    const route = await getLiveSiteRoute(basePath);
    if (route === null || route?.source === "roblox") return null;
    let namespace: string | undefined;
    if (route) {
      const { data, error } = await supabaseAdmin().from("games").select("namespace,url_style").eq("id", route.game_id).maybeSingle();
      if (error) throw new Error("Game route identity unavailable");
      if (data?.url_style !== "page_type") return null;
      namespace = data.namespace;
    } else {
      // Phase 4 outage fallback. Exact stored paths only; never guess a namespace
      // from a globally shared slug, and never query all eight page families.
      const section = basePath.split("/")[1];
      const kind = ({games:"wiki",wiki:basePath.split("/").length>3?"collection":"wiki",codes:"code",tools:"tool",maps:"map",quizzes:"quiz",checklists:"checklist",catalog:"catalog"} as Record<string,string>)[section];
      if (!kind) return null;
      const { data, error } = await supabaseAdmin().from(`game_${kind}_pages_view`).select("namespace").eq("canonical_path", basePath).maybeSingle();
      if (error) throw new Error("Game route fallback unavailable");
      namespace = data?.namespace;
    }
    return namespace || null;
  } catch (error) {
    console.error("[game-routes] Game route lookup failed.");
    throw error;
  }
});
