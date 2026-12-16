import { beforeEach, expect, it, vi } from "vitest";

type Article = { id: string; universe_id: number; published_at: string; created_at: string; updated_at: string; universe: Record<string, unknown> };
const state = vi.hoisted(() => ({
  articles: [] as Article[],
  universes: [] as Array<Record<string, unknown>>,
  ranges: [] as Array<[number, number]>,
  universeReads: [] as Array<{ unnamed: boolean; range: [number, number]; order: string[] }>,
  articleUniverseIds: [] as unknown[][],
  archiveFilters: [] as Array<Record<string, unknown>>
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/site-route-page", () => ({ getLiveSiteRoute: async () => undefined }));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: () => ({
    from(table: string) {
      const filters: Record<string, unknown> = {};
      let universeIds: unknown[] | null = null;
      let range: [number, number] | null = null;
      const order: string[] = [];
      const result = () => {
        if (table === "articles") {
          // Like PostgREST: never more than 1,000 rows, whatever the limit or range asks for.
          const [start, end] = range ?? [0, 9999];
          state.ranges.push([start, end]);
          if (universeIds) state.articleUniverseIds.push(universeIds);
          const matching = universeIds ? state.articles.filter((article) => universeIds!.includes(article.universe_id)) : state.articles;
          return { data: matching.slice(start, Math.min(end + 1, start + 1000)), error: null };
        }
        if (table === "roblox_universes") {
          // One read takes named and slug matches, the other only games without a display name.
          const unnamed = filters.display_name === null;
          const [start, end] = range ?? [0, 999];
          state.universeReads.push({ unnamed, range: [start, end], order });
          const rows = unnamed ? state.universes.filter((universe) => universe.display_name === null) : state.universes.filter((universe) => universe.display_name !== null);
          return { data: rows.slice(start, Math.min(end + 1, start + 1000)), error: null };
        }
        if (table === "published_articles_view") {
          state.archiveFilters.push({ ...filters });
          const count = typeof filters.universe_id === "number"
            ? state.articles.filter((article) => article.universe_id === filters.universe_id).length
            : 0;
          return { data: [], count, error: null, status: 200 };
        }
        return { data: [], error: null };
      };
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { filters[column] = value; return query; },
        is: (column: string, value: unknown) => { filters[column] = value; return query; },
        in: (_column: string, values: unknown[]) => { universeIds = values; return query; },
        or: () => query,
        ilike: () => query,
        order: (column: string) => { order.push(column); return query; },
        limit: () => query,
        range: (start: number, end: number) => { range = [start, end]; return query; },
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(result()).then(resolve, reject)
      };
      return query;
    }
  })
}));

import { listArticleGameSummaries, listPublishedArticlesByArticleGameSlugPage } from "../db";

function articles(count: number, universe: { universe_id: number; slug: string; display_name: string; name: string }, offset: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${universe.universe_id}-${index}`,
    universe_id: universe.universe_id,
    published_at: new Date(Date.UTC(2026, 11, 1) - (offset + index) * 60_000).toISOString(),
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    universe: { ...universe, icon_url: null }
  }));
}

beforeEach(() => {
  // 1,263 published articles, like production: the newest 1,000 are one game,
  // and every Slime RNG article is older than that.
  state.articles = [
    ...articles(1000, { universe_id: 1, slug: "recent-game-1", display_name: "Recent Game", name: "Recent Game" }, 0),
    ...articles(263, { universe_id: 9792947201, slug: "slime-rng", display_name: "Slime RNG", name: "Slime RNG" }, 1000)
  ];
  // The name search is loose: it also returns a game whose slug is different.
  state.universes = [
    { universe_id: 5, slug: "slime-rng-2", display_name: "Slime RNG 2", name: "Slime RNG 2", icon_url: null },
    { universe_id: 9792947201, slug: "slime-rng", display_name: "Slime RNG", name: "Slime RNG", icon_url: null }
  ];
  state.ranges = [];
  state.universeReads = [];
  state.articleUniverseIds = [];
  state.archiveFilters = [];
});

it("reads every page of published articles, not just the first 1,000", async () => {
  const games = await listArticleGameSummaries();
  expect(state.ranges).toEqual([[0, 999], [1000, 1999]]);
  expect(games.map((game) => [game.slug, game.articleCount])).toEqual([["recent-game", 1000], ["slime-rng", 263]]);
});

it("resolves the archive for a game whose articles are all past the first 1,000", async () => {
  const archive = await listPublishedArticlesByArticleGameSlugPage("slime-rng", 1, 20);
  expect(archive?.game).toMatchObject({ slug: "slime-rng", title: "Slime RNG", universeId: 9792947201, articleCount: 263 });
  // Only this game's articles are read, so one short page is enough.
  expect(state.ranges).toEqual([[0, 999]]);
  expect(state.archiveFilters).toEqual([{ is_published: true, universe_id: 9792947201 }]);
});

it("has no archive for a game without published articles or an unknown slug", async () => {
  expect(await listPublishedArticlesByArticleGameSlugPage("slime-rng-2", 1, 20)).toBeNull();
  expect(await listPublishedArticlesByArticleGameSlugPage("missing-game", 1, 20)).toBeNull();
  expect(state.archiveFilters).toEqual([]);
});

it("stops after a short page", async () => {
  state.articles = state.articles.slice(0, 1000);
  await listArticleGameSummaries();
  expect(state.ranges).toEqual([[0, 999], [1000, 1999]]);
  state.ranges = [];
  state.articles = state.articles.slice(0, 10);
  await listArticleGameSummaries();
  expect(state.ranges).toEqual([[0, 999]]);
});

it("finds a game whose name match sits past the first 1,000 candidates", async () => {
  const others = Array.from({ length: 1200 }, (_, index) => ({
    universe_id: index + 10, slug: `slime-rng-${index}`, display_name: `Slime RNG ${index}`, name: `Slime RNG ${index}`, icon_url: null
  }));
  state.universes = [...others, ...state.universes];
  const archive = await listPublishedArticlesByArticleGameSlugPage("slime-rng", 1, 20);
  expect(archive?.game).toMatchObject({ slug: "slime-rng", universeId: 9792947201, articleCount: 263 });
  expect(state.universeReads.filter((read) => !read.unnamed)).toEqual([
    { unnamed: false, range: [0, 999], order: ["universe_id"] },
    { unnamed: false, range: [1000, 1999], order: ["universe_id"] }
  ]);
});

it("checks games without a display name even when a named game has the same slug", async () => {
  const unnamed = { universe_id: 7001, slug: "slime-rng-7001", display_name: null, name: "Slime RNG", icon_url: null };
  // The named match has no articles. The unnamed one has them, past 1,000 unnamed candidates.
  state.universes = [
    { universe_id: 6, slug: "slime-rng", display_name: "Slime RNG", name: "Slime RNG", icon_url: null },
    ...Array.from({ length: 1000 }, (_, index) => ({
      universe_id: index + 10, slug: `other-${index}`, display_name: null, name: `Slime RNG Fan ${index}`, icon_url: null
    })),
    unnamed
  ];
  state.articles = articles(3, { ...unnamed, display_name: "Slime RNG" }, 0);
  const archive = await listPublishedArticlesByArticleGameSlugPage("slime-rng", 1, 20);
  expect(archive?.game).toMatchObject({ slug: "slime-rng", title: "Slime RNG", universeId: 7001, articleCount: 3 });
  expect(state.articleUniverseIds.map((ids) => [...ids].sort())).toEqual([[6, 7001]]);
  expect(state.universeReads.filter((read) => read.unnamed).map((read) => read.range)).toEqual([[0, 999], [1000, 1999]]);
});
