import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; filters: Array<[string, string, unknown]> }>,
  rows: {} as Record<string, Array<Record<string, string>>>,
  error: null as unknown
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: () => ({
    from(table: string) {
      const call = { table, filters: [] as Array<[string, string, unknown]> };
      state.calls.push(call);
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { call.filters.push(["eq", column, value]); return query; },
        in: (column: string, values: unknown) => { call.filters.push(["in", column, values]); return query; },
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve({ data: state.error ? null : state.rows[table] ?? [], error: state.error }).then(resolve, reject)
      };
      return query;
    }
  })
}));

import { codePageLinkSlugs, unlinkMissingCodePages } from "../code-page-interlinks";
import { keepLiveCodePageLinks } from "../code-page-interlinks-live";

const COPY = [
  "Try [Zombie Defense codes](/codes/zombie-defense) and [Fruit Tower Defense codes](/codes/fruit-tower-defense).",
  "Or [Anime Codes](https://bloxodes.com/codes/Anime-Game/ \"Anime\"), [GTA codes](/codes/gta-5) and ![art](/codes/fruit-tower-defense).",
  "Browse [all codes](/codes), [page two](/codes/page/2) and the [wiki](/wiki/zombie-defense)."
].join("\n");

describe("code page interlink parsing", () => {
  it("finds every /codes/<slug> link target once, ignoring images, the index and pagination", () => {
    expect(codePageLinkSlugs(COPY)).toEqual(["zombie-defense", "fruit-tower-defense", "anime-game", "gta-5"]);
  });

  it("turns links to missing code pages into their label and keeps the rest", () => {
    const result = unlinkMissingCodePages(COPY, new Set(["zombie-defense", "anime-game"]));
    expect(result).toContain("[Zombie Defense codes](/codes/zombie-defense)");
    expect(result).toContain(" and Fruit Tower Defense codes.");
    expect(result).toContain("[Anime Codes](https://bloxodes.com/codes/Anime-Game/ \"Anime\")");
    expect(result).toContain(", GTA codes and ![art](/codes/fruit-tower-defense)");
    expect(result).toContain("[all codes](/codes), [page two](/codes/page/2) and the [wiki](/wiki/zombie-defense)");
  });
});

describe("keepLiveCodePageLinks", () => {
  beforeEach(() => {
    state.calls = [];
    state.rows = {};
    state.error = null;
  });

  it("keeps links to published Roblox and shared-game code pages only", async () => {
    state.rows = {
      code_pages: [{ slug: "zombie-defense" }, { slug: "anime-game" }],
      game_code_pages_view: [{ canonical_path: "/codes/gta-5" }]
    };
    const result = await keepLiveCodePageLinks(COPY);
    expect(state.calls).toEqual([
      { table: "code_pages", filters: [["eq", "is_published", true], ["in", "slug", ["zombie-defense", "fruit-tower-defense", "anime-game", "gta-5"]]] },
      { table: "game_code_pages_view", filters: [["eq", "is_published", true], ["in", "canonical_path", ["/codes/fruit-tower-defense", "/codes/gta-5"]]] }
    ]);
    expect(result).toContain("[GTA codes](/codes/gta-5)");
    expect(result).toContain(" and Fruit Tower Defense codes.");
    expect(codePageLinkSlugs(result)).toEqual(["zombie-defense", "anime-game", "gta-5"]);
  });

  it("skips the shared-game query when every target is a live Roblox code page", async () => {
    state.rows = { code_pages: ["zombie-defense", "fruit-tower-defense", "anime-game", "gta-5"].map((slug) => ({ slug })) };
    expect(await keepLiveCodePageLinks(COPY)).toBe(COPY);
    expect(state.calls.map((call) => call.table)).toEqual(["code_pages"]);
  });

  it("does not query copy without code page links", async () => {
    expect(await keepLiveCodePageLinks("See the [wiki](/wiki/x).")).toBe("See the [wiki](/wiki/x).");
    expect(state.calls).toEqual([]);
  });

  it("keeps the stored copy when the check fails", async () => {
    state.error = new Error("timeout");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await keepLiveCodePageLinks(COPY)).toBe(COPY);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});
