import { beforeEach, expect, it, vi } from "vitest";

type Article = { id: string; universe_id: number; published_at: string; created_at: string; updated_at: string; universe: Record<string, unknown> };
const state = vi.hoisted(() => ({
  articles: [] as Article[],
  ranges: [] as Array<[number, number]>,
  archiveFilters: [] as Array<Record<string, unknown>>
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/site-route-page", () => ({ getLiveSiteRoute: async () => undefined }));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: () => ({
    from(table: string) {
      const filters: Record<string, unknown> = {};
      let range: [number, number] | null = null;
      const result = () => {
        if (table === "articles") {
          // Like PostgREST: never more than 1,000 rows, whatever the limit or range asks for.
          const [start, end] = range ?? [0, 9999];
          state.ranges.push([start, end]);
          return { data: state.articles.slice(start, Math.min(end + 1, start + 1000)), error: null };
        }
        if (table === "published_articles_view") {
          state.archiveFilters.push({ ...filters });
          return { data: [], count: 0, error: null, status: 200 };
        }
        return { data: [], error: null };
      };
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { filters[column] = value; return query; },
        is: (column: string, value: unknown) => { filters[column] = value; return query; },
        order: () => query,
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
  state.ranges = [];
  state.archiveFilters = [];
});

it("reads every page of published articles, not just the first 1,000", async () => {
  const games = await listArticleGameSummaries();
  expect(state.ranges).toEqual([[0, 999], [1000, 1999]]);
  expect(games.map((game) => [game.slug, game.articleCount])).toEqual([["recent-game", 1000], ["slime-rng", 263]]);
});

it("resolves the archive for a game whose articles are all past the first 1,000", async () => {
  const archive = await listPublishedArticlesByArticleGameSlugPage("slime-rng", 1, 20);
  expect(archive?.game).toMatchObject({ slug: "slime-rng", title: "Slime RNG", universeId: 9792947201 });
  expect(state.archiveFilters).toEqual([{ is_published: true, universe_id: 9792947201 }]);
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
