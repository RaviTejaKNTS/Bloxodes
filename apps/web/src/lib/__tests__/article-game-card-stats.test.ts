import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => { throw new Error("tests pass their own client"); } }));

import { isBloxodesStatsGameUrl, resolveArticleGameCardStats } from "../article-game-card-stats";
import type { RenderableArticleContentBlock } from "../article-blocks";

type Row = { universe_id: number; slug: string | null; name: string | null };
type Result = { data: Row[] | null; error: { message: string } | null };

function fakeClient(tables: Record<string, Row[] | Error | { message: string } | undefined>) {
  const calls: { table: string; select: string; ids: number[] }[] = [];
  const client = {
    from(table: string) {
      return {
        select(select: string) {
          return {
            async in(column: string, ids: number[]): Promise<Result> {
              expect(column).toBe("universe_id");
              calls.push({ table, select, ids });
              const source = tables[table] ?? [];
              if (source instanceof Error) throw source;
              if (!Array.isArray(source)) return { data: null, error: source };
              return { data: source.filter((row) => ids.includes(row.universe_id)), error: null };
            }
          };
        }
      };
    }
  };
  return { calls, sb: () => client as unknown as SupabaseClient };
}

const card = (id: string, universeId: number, statsUrl?: string): RenderableArticleContentBlock => ({
  kind: "roblox-game-card",
  data: { schema: 1, id, universeId, name: `Game ${universeId}`, image: "https://tr.rbxcdn.com/icon.png", robloxUrl: `https://www.roblox.com/games/${universeId}`, ...(statsUrl ? { statsUrl } : {}) }
});
const statsUrls = (blocks: RenderableArticleContentBlock[]) =>
  blocks.map((block) => (block.kind === "roblox-game-card" ? block.data.statsUrl : block.kind));

describe("isBloxodesStatsGameUrl", () => {
  it("accepts root-relative and bloxodes.com stats game URLs only", () => {
    expect(isBloxodesStatsGameUrl("/stats/games/slime-rng")).toBe(true);
    expect(isBloxodesStatsGameUrl("/stats/games/slime-rng#history")).toBe(true);
    expect(isBloxodesStatsGameUrl("/stats/games/slime-rng?ref=article#top")).toBe(true);
    expect(isBloxodesStatsGameUrl("https://bloxodes.com/stats/games/slime-rng-1")).toBe(true);
    expect(isBloxodesStatsGameUrl("https://www.bloxodes.com/stats/games/slime-rng-1?tab=1")).toBe(true);
    expect(isBloxodesStatsGameUrl("//bloxodes.com/stats/games/slime-rng")).toBe(false);
    expect(isBloxodesStatsGameUrl("https://example.com/stats/games/slime-rng")).toBe(false);
    expect(isBloxodesStatsGameUrl("/stats/reports/roblox-october-2026")).toBe(false);
    expect(isBloxodesStatsGameUrl("https://www.roblox.com/games/1")).toBe(false);
    expect(isBloxodesStatsGameUrl(undefined)).toBe(false);
  });
});

describe("resolveArticleGameCardStats", () => {
  it("does not query when no card links to Bloxodes stats", async () => {
    const { calls, sb } = fakeClient({});
    const blocks: RenderableArticleContentBlock[] = [{ kind: "markdown", markdown: "Hi" }, card("a", 1), card("b", 2, "https://example.com/x")];
    expect(await resolveArticleGameCardStats(blocks, sb)).toBe(blocks);
    expect(calls).toEqual([]);
  });

  it("rewrites links from the current index, falls back to roblox_universes and drops dead universes", async () => {
    const { calls, sb } = fakeClient({
      stats_game_current_index: [{ universe_id: 1, slug: "slime-rng", name: "Slime RNG" }],
      roblox_universes: [{ universe_id: 2, slug: null, name: "Tower Run" }]
    });
    const blocks = [
      { kind: "markdown", markdown: "Intro" } as RenderableArticleContentBlock,
      card("a", 1, "/stats/games/slime-rng"),
      card("b", 2, "https://bloxodes.com/stats/games/tower-run"),
      card("c", 3178508004, "https://www.bloxodes.com/stats/games/removed-3178508004"),
      card("d", 4, "https://example.com/stats/games/elsewhere"),
      card("e", 1, "/stats/games/slime-rng-1"),
      card("f", 1, "/stats/games/slime-rng?ref=article#history")
    ];
    const resolved = await resolveArticleGameCardStats(blocks, sb);
    expect(statsUrls(resolved)).toEqual([
      "markdown",
      "/stats/games/slime-rng-1",
      "/stats/games/tower-run-2",
      undefined,
      "https://example.com/stats/games/elsewhere",
      "/stats/games/slime-rng-1",
      "/stats/games/slime-rng-1?ref=article#history"
    ]);
    expect(calls).toEqual([
      { table: "stats_game_current_index", select: "universe_id,slug,name", ids: [1, 2, 3178508004] },
      { table: "roblox_universes", select: "universe_id,slug,name", ids: [2, 3178508004] }
    ]);
  });

  it("skips the fallback query when the index has every game", async () => {
    const { calls, sb } = fakeClient({ stats_game_current_index: [{ universe_id: 1, slug: "slime-rng-1", name: "Slime RNG" }] });
    expect(statsUrls(await resolveArticleGameCardStats([card("a", 1, "/stats/games/slime-rng")], sb))).toEqual(["/stats/games/slime-rng-1"]);
    expect(calls.map((call) => call.table)).toEqual(["stats_game_current_index"]);
  });

  it("keeps stored links when a lookup errors or throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const blocks = [card("a", 1, "/stats/games/slime-rng"), card("b", 9, "/stats/games/gone-9")];
    for (const failure of [{ stats_game_current_index: { message: "boom" } }, { roblox_universes: new Error("network") }]) {
      const { sb } = fakeClient(failure);
      expect(await resolveArticleGameCardStats(blocks, sb)).toBe(blocks);
    }
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});
